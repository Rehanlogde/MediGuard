import { useCallback, useEffect, useState } from "react";
import { api } from "../services/api.js";

export function useResource(paths) {
  const key = JSON.stringify(paths);
  const [version, setVersion] = useState(0);
  const [state, setState] = useState({
    data: [],
    loading: true,
    error: "",
    key: null,
    version: -1,
  });
  useEffect(() => {
    const controller = new AbortController();
    setState({ data: [], loading: true, error: "", key, version });
    Promise.all(
      JSON.parse(key).map((path) => api(path, { signal: controller.signal })),
    )
      .then((data) => {
        if (!controller.signal.aborted)
          setState({ data, loading: false, error: "", key, version });
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setState({
            data: [],
            loading: false,
            error: error.message,
            key,
            version,
          });
      });
    return () => controller.abort();
  }, [key, version]);
  const reload = useCallback(() => setVersion((value) => value + 1), []);
  return {
    ...state,
    loading: state.loading || state.key !== key || state.version !== version,
    reload,
  };
}
