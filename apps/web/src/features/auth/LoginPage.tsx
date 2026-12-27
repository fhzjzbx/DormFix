import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { homeForRole, useAuth } from "../../app/auth";
import { ErrorBox } from "../shared/page-ui";

export function LoginPage() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    if (user) navigate(homeForRole(user.role), { replace: true });
  }, [user, navigate]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const current = await login(email, password);
      navigate(homeForRole(current.role), { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }

  const demos: Array<[string, string]> = [
    ["学生", "student1@dormfix.local"],
    ["管理员", "admin1@dormfix.local"],
    ["系统管理员", "system.admin@dormfix.local"],
    ["王师傅", "worker.wang@dormfix.local"],
    ["李师傅", "worker.li@dormfix.local"],
    ["赵师傅", "worker.zhao@dormfix.local"],
    ["陈师傅", "worker.chen@dormfix.local"],
    ["孙师傅", "worker.sun@dormfix.local"],
    ["周师傅", "worker.zhou@dormfix.local"],
  ];
  return (
    <div className="login-page">
      <section className="login-visual">
        <div className="login-brand">
          <span>D</span>
          <div>
            <strong>DormFix</strong>
            <small>宿舍报修服务平台</small>
          </div>
        </div>
        <div className="login-copy">
          <span className="eyebrow">校园维修 · 智能协作</span>
          <h1>
            从报修到验收，
            <br />
            让每一步都清晰可追踪。
          </h1>
          <p>
            统一学生报修、管理员派工、维修执行、配件协同与现场验收，并通过历史维修数据持续校准预计维修时间。
          </p>
          <div className="login-features">
            <span>✓ 多角色权限</span>
            <span>✓ 智能派工建议</span>
            <span>✓ Navi 智能导航</span>
            <span>✓ 外部系统同步</span>
          </div>
        </div>
      </section>
      <section className="login-panel">
        <form className="login-card" onSubmit={submit}>
          <span className="eyebrow">欢迎回来</span>
          <h2>登录 DormFix</h2>
          <p>使用你的校园维修服务账号继续。</p>
          <ErrorBox error={error} />
          <label>
            邮箱
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              type="email"
              autoComplete="username"
            />
          </label>
          <label>
            密码
            <input
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              type="password"
              autoComplete="current-password"
            />
          </label>
          <button className="primary-button login-submit" disabled={loading}>
            {loading ? "正在登录…" : "登录"}
          </button>
          <div className="demo-box">
            <strong>演示账号</strong>
            <small>点击账号只填入邮箱，密码请从课程演示说明获取。</small>
            <div>
              {demos.map(([label, account]) => (
                <button
                  type="button"
                  key={account}
                  aria-pressed={email === account}
                  onClick={() => setEmail(account)}
                >
                  <b>{label}</b>
                  <span>{account}</span>
                </button>
              ))}
            </div>
          </div>
        </form>
      </section>
    </div>
  );
}
