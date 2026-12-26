import {
  Component,
  useState,
  useEffect,
  type ComponentType,
  type ReactNode,
} from "react";

// Start only the requested page alongside the snapshot download.
export function routeComponent<P extends object>(
  load: () => Promise<{ default: ComponentType<P> }>,
  initial: boolean,
  waiting: ReactNode = <p role="status">正在載入…</p>,
) {
  let loaded: ComponentType<P> | undefined;
  function start() {
    return load().then((module) => (loaded = module.default));
  }
  if (initial) void start().catch(() => undefined);
  return function Route(props: P) {
    const [View, setView] = useState(() => loaded);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
      if (View) return;
      let active = true;
      start().then(
        (view) => {
          if (active) setView(() => view);
        },
        () => {
          if (active) setFailed(true);
        },
      );
      return () => {
        active = false;
      };
    }, [View]);
    if (failed) throw new Error("Route import failed");
    return View ? <View {...props} /> : waiting;
  };
}

export class Deferred extends Component<{ name: string; children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    const { name, children } = this.props;
    if (this.state.failed)
      return (
        <section role="alert" className="card">
          <p>{name}載入失敗。請確認網路後重新整理，未儲存的設定會清除。</p>
          <button onClick={() => location.reload()}>重新整理</button>
        </section>
      );
    return children;
  }
}
