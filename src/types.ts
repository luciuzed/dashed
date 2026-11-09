export type Theme = 'system' | 'light' | 'dark';

export interface Task {
  id: number;
  title: string;
  done: boolean;
}

export interface Dashboard {
  tasks: Task[];
  theme: Theme;
}

export interface Fault {
  code: string;
  message: string;
}

export function describe(error: unknown): Fault {
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return {
      message: String(error.message),
      code: 'code' in error ? String(error.code) : 'unexpected',
    };
  }
  return { code: 'unexpected', message: typeof error === 'string' ? error : 'Something went wrong. Try again.' };
}
