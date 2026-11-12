use serde::Serialize;
use std::{
    collections::HashMap,
    time::{Duration, Instant},
};
use windows::{
    Win32::{
        Graphics::Dxgi::{CreateDXGIFactory1, DXGI_ADAPTER_FLAG_SOFTWARE, IDXGIFactory1},
        System::Performance::{
            PDH_FMT_COUNTERVALUE_ITEM_W, PDH_FMT_DOUBLE, PDH_HCOUNTER, PDH_HQUERY,
            PdhAddEnglishCounterW, PdhCloseQuery, PdhCollectQueryData,
            PdhGetFormattedCounterArrayW, PdhOpenQueryW,
        },
    },
    core::{PCWSTR, w},
};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Stats {
    cpu: Option<f32>,
    ram_used: u64,
    ram_total: u64,
    gpus: Vec<Gpu>,
}

#[derive(Serialize)]
struct Gpu {
    name: String,
    load: Option<f64>,
}

#[derive(Clone, Copy, Eq, Hash, PartialEq)]
struct AdapterId(u32, u32);

struct GpuQuery {
    query: PDH_HQUERY,
    counter: PDH_HCOUNTER,
}

// StatsSampler owns the PDH handles. Callers serialize access with a mutex.
unsafe impl Send for GpuQuery {}

impl Drop for GpuQuery {
    fn drop(&mut self) {
        unsafe { PdhCloseQuery(self.query) };
    }
}

impl GpuQuery {
    fn open() -> Option<Self> {
        let mut query = PDH_HQUERY::default();
        if unsafe { PdhOpenQueryW(PCWSTR::null(), 0, &mut query) } != 0 {
            return None;
        }
        let mut result = Self {
            query,
            counter: PDH_HCOUNTER::default(),
        };
        let status = unsafe {
            PdhAddEnglishCounterW(
                query,
                w!(r"\GPU Engine(*)\Utilization Percentage"),
                0,
                &mut result.counter,
            )
        };
        (status == 0).then_some(result)
    }

    fn collect(&self) -> Option<HashMap<AdapterId, f64>> {
        if unsafe { PdhCollectQueryData(self.query) } != 0 {
            return None;
        }
        let (mut size, mut count) = (0, 0);
        unsafe {
            PdhGetFormattedCounterArrayW(self.counter, PDH_FMT_DOUBLE, &mut size, &mut count, None)
        };
        if size == 0 || size > 16 * 1024 * 1024 {
            return None;
        }
        let mut words = vec![0u64; (size as usize).div_ceil(8)];
        let buffer = words.as_mut_ptr().cast::<PDH_FMT_COUNTERVALUE_ITEM_W>();
        let status = unsafe {
            PdhGetFormattedCounterArrayW(
                self.counter,
                PDH_FMT_DOUBLE,
                &mut size,
                &mut count,
                Some(buffer),
            )
        };
        if status != 0
            || count as usize > words.len() * 8 / size_of::<PDH_FMT_COUNTERVALUE_ITEM_W>()
        {
            return None;
        }
        let items = unsafe { std::slice::from_raw_parts(buffer, count as usize) };
        let mut engines: HashMap<(AdapterId, u32, u32), f64> = HashMap::new();
        for item in items {
            if item.szName.is_null() || item.FmtValue.CStatus > 1 {
                continue;
            }
            let value = unsafe { item.FmtValue.Anonymous.doubleValue };
            if !value.is_finite() || value < 0.0 {
                continue;
            }
            if let Ok(name) = unsafe { item.szName.to_string() }
                && let Some(engine) = engine_key(&name)
            {
                *engines.entry(engine).or_default() += value;
            }
        }
        let mut adapters: HashMap<AdapterId, f64> = HashMap::new();
        for ((id, _, _), value) in engines {
            let entry = adapters.entry(id).or_default();
            *entry = entry.max(value.min(100.0));
        }
        Some(adapters)
    }
}

fn engine_key(name: &str) -> Option<(AdapterId, u32, u32)> {
    let (_, fields) = name.split_once("_luid_")?;
    let mut fields = fields.split('_');
    let high = u32::from_str_radix(fields.next()?.strip_prefix("0x")?, 16).ok()?;
    let low = u32::from_str_radix(fields.next()?.strip_prefix("0x")?, 16).ok()?;
    if fields.next()? != "phys" {
        return None;
    }
    let physical = fields.next()?.parse().ok()?;
    if fields.next()? != "eng" {
        return None;
    }
    let engine = fields.next()?.parse().ok()?;
    Some((AdapterId(high, low), physical, engine))
}

fn adapters() -> Vec<(AdapterId, String)> {
    let Ok(factory) = (unsafe { CreateDXGIFactory1::<IDXGIFactory1>() }) else {
        return vec![];
    };
    let mut result = Vec::new();
    for index in 0..32 {
        let Ok(adapter) = (unsafe { factory.EnumAdapters1(index) }) else {
            break;
        };
        let Ok(info) = (unsafe { adapter.GetDesc1() }) else {
            continue;
        };
        if info.Flags & DXGI_ADAPTER_FLAG_SOFTWARE.0 as u32 != 0 {
            continue;
        }
        let end = info
            .Description
            .iter()
            .position(|&unit| unit == 0)
            .unwrap_or(info.Description.len());
        result.push((
            AdapterId(info.AdapterLuid.HighPart as u32, info.AdapterLuid.LowPart),
            String::from_utf16_lossy(&info.Description[..end])
                .trim()
                .to_owned(),
        ));
    }
    result
}

pub struct StatsSampler {
    system: sysinfo::System,
    adapters: Vec<(AdapterId, String)>,
    gpu: Option<GpuQuery>,
    last: Option<Instant>,
}

impl StatsSampler {
    pub fn new() -> Self {
        Self {
            system: sysinfo::System::new(),
            adapters: vec![],
            gpu: None,
            last: None,
        }
    }

    pub fn sample(&mut self) -> Stats {
        let warm_up = self
            .last
            .is_none_or(|last| last.elapsed() > Duration::from_secs(8));
        if warm_up {
            self.system = sysinfo::System::new();
            self.adapters = adapters();
            self.gpu = GpuQuery::open();
        }
        self.last = Some(Instant::now());
        self.system.refresh_cpu_usage();
        self.system.refresh_memory();
        let load = self.gpu.as_ref().and_then(GpuQuery::collect);
        let gpus = self
            .adapters
            .iter()
            .map(|(id, name)| Gpu {
                name: name.clone(),
                load: if warm_up {
                    None
                } else {
                    load.as_ref().and_then(|sample| sample.get(id).copied())
                },
            })
            .collect();
        Stats {
            cpu: (!warm_up).then(|| self.system.global_cpu_usage()),
            ram_used: self.system.used_memory(),
            ram_total: self.system.total_memory(),
            gpus,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_first_sample_waits_for_cpu_and_gpu_counters() {
        let mut sampler = StatsSampler::new();
        let first = sampler.sample();

        assert!(first.cpu.is_none());
        assert!(first.gpus.iter().all(|gpu| gpu.load.is_none()));
        assert!(first.ram_total > 0);
        assert!(first.ram_used <= first.ram_total);
    }

    #[test]
    fn reads_counter_instance_adapter_and_physical_engine() {
        let (id, physical, engine) =
            engine_key("pid_672_luid_0x00000000_0x0000d5c8_phys_0_eng_5_engtype_VideoDecode")
                .unwrap();
        assert!(id == AdapterId(0, 0xd5c8));
        assert_eq!((physical, engine), (0, 5));
        assert!(engine_key("no adapter").is_none());
    }
}
