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

  const mobileDemo =
    import.meta.env.DEV &&
    import.meta.env.VITE_MOBILE_DEMO === "true" &&
    window.matchMedia("(max-width: 820px), (pointer: coarse)").matches;
  function submit(event: FormEvent) {
    event.preventDefault();
    void signIn(email, password);
  }
  async function signIn(account: string, credential: string) {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const current = await login(account, credential);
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
          <span className="eyebrow">校园维修服务</span>
          <h1>
            宿舍里的小问题，
            <br />
            有人接手，有处跟进。
          </h1>
          <p>学生提交报修，宿管安排师傅上门。维修进度和验收结果，都能在这里查看。</p>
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
              placeholder="请输入校园账号邮箱"
              autoComplete="username"
            />
          </label>
          <label>
            密码
            <input
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              type="password"
              placeholder="请输入密码"
              autoComplete="current-password"
            />
          </label>
          <button className="primary-button login-submit" disabled={loading}>
            {loading ? "正在登录…" : "登录"}
          </button>
          <div className="demo-box">
            <strong>演示账号</strong>
            <small>
              {mobileDemo
                ? "点击下方演示账号直接登录。"
                : "点击账号只填入邮箱，密码请从课程演示说明获取。"}
            </small>
            <div>
              {demos.map(([label, account]) => (
                <button
                  type="button"
                  key={account}
                  title={account}
                  aria-pressed={email === account}
                  disabled={loading}
                  onClick={() => {
                    setEmail(account);
                    if (mobileDemo) void signIn(account, "DormFix123!");
                  }}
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
