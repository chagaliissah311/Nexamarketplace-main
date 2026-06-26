const isBrowser = typeof window !== 'undefined';
const isDev = process.env.NODE_ENV !== 'production';

const clientLogger = {
  info: (...args) => {
    if (isBrowser && isDev) console.info(...args);
  },
  warn: (...args) => {
    if (isBrowser && isDev) console.warn(...args);
  },
  error: (...args) => {
    if (isBrowser && isDev) console.error(...args);
  },
  log: (...args) => {
    if (isBrowser && isDev) console.log(...args);
  },
};

export default clientLogger;
