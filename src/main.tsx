import { render } from 'preact';
import { Clock } from './clock';
import './style.css';

function Brand() {
  return <h1 class="brand"><img src="/dashed.svg" alt="Dashed" width={36} height={36} /></h1>;
}

function App() {
  return <div class="shell">
    <header class="masthead">
      <div class="masthead-content">
        <Brand />
      </div>
    </header>
    <main class="board-frame" aria-label="Dashboard">
      <div class="board">
        <section class="widget widget-clock" data-widget="clock" aria-label="Clock">
          <div class="widget-body"><Clock /></div>
        </section>
      </div>
    </main>
  </div>;
}

render(<App />, document.getElementById('app')!);
