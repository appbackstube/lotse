export function createTimeout() {
  let pending: ReturnType<typeof setTimeout> | undefined;
  const cancel = () => {
    clearTimeout(pending);
    pending = undefined;
  };
  return {
    cancel,
    schedule(callback: () => void, delay: number) {
      cancel();
      pending = setTimeout(() => {
        pending = undefined;
        callback();
      }, delay);
    },
  };
}
