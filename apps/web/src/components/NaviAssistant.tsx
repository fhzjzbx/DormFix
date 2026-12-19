import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { apiFetch } from "../app/api";
import type { NaviResult } from "../app/types";

export function NaviAssistant() {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<NaviResult | null>(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const handler = (event: Event) => {
      const custom = event as CustomEvent<string>;
      setQuestion(custom.detail ?? "");
      setOpen(true);
      setTimeout(() => {
        if (custom.detail) void resolve(custom.detail);
      }, 0);
    };
    window.addEventListener("dormfix-navi-question", handler);
    return () => window.removeEventListener("dormfix-navi-question", handler);
  }, [location.pathname]);

  async function resolve(text = question) {
    const normalized = text.trim();
    if (!normalized) return;
    setLoading(true);
    try {
      const data = await apiFetch<NaviResult>("/navi/resolve", {
        method: "POST",
        body: JSON.stringify({ question: normalized, currentRoute: location.pathname }),
      });
      setResult(data);
    } catch (error) {
      setResult({
        outcome: "FALLBACK",
        intent: null,
        target: null,
        suggestions: [],
        requiresUserConfirmation: false,
        message: error instanceof Error ? error.message : "Navi 暂时不可用。",
      });
    } finally {
      setLoading(false);
    }
  }

  const go = (route: string) => {
    setOpen(false);
    setQuestion("");
    setResult(null);
    navigate(route);
  };

  return (
    <>
      <button
        className="navi-fab"
        onClick={() => setOpen((value) => !value)}
        aria-label="Navi AI 导航助手"
      >
        <span>AI</span>
      </button>
      {open && (
        <section className="navi-panel">
          <header>
            <div>
              <strong>Navi 导航助手</strong>
              <span>Beta</span>
              <small>只推荐有权限的页面，不执行业务写操作</small>
            </div>
            <button onClick={() => setOpen(false)}>×</button>
          </header>
          <div className="navi-body">
            <div className="navi-message">告诉我你想做什么，我会帮你定位 DormFix 功能。</div>
            {result && (
              <div className={`navi-result ${result.outcome.toLowerCase()}`}>
                <strong>{result.message}</strong>
                {result.intent && (
                  <small>
                    识别：{result.intent.label} · {Math.round(result.intent.confidence * 100)}%
                  </small>
                )}
                {result.target && (
                  <button className="primary-button small" onClick={() => go(result.target!.route)}>
                    打开 {result.target.label}
                  </button>
                )}
                {result.suggestions.length > 0 && (
                  <div className="navi-suggestions">
                    {result.suggestions.map((item) => (
                      <button key={item.route} onClick={() => go(item.route)}>
                        {item.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            <div className="navi-presets">
              <button
                onClick={() => {
                  setQuestion("查看我的通知");
                  void resolve("查看我的通知");
                }}
              >
                查看通知
              </button>
              <button
                onClick={() => {
                  setQuestion("打开我的工作台");
                  void resolve("打开我的工作台");
                }}
              >
                打开工作台
              </button>
            </div>
          </div>
          <form
            className="navi-input"
            onSubmit={(event) => {
              event.preventDefault();
              void resolve();
            }}
          >
            <input
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="例如：我想查看之前的报修进度"
            />
            <button disabled={loading}>{loading ? "…" : "➜"}</button>
          </form>
        </section>
      )}
    </>
  );
}
