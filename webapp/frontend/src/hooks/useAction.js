import { useState } from "react";
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(task) {
    setBusy(true);
    setError("");
    try {
      await task();
      return true;
    } catch (error) {
      setError(error.message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run };
}
