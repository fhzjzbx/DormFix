import { useRef, useState, useEffect, type FormEvent } from "react";
import { apiFetch } from "../app/api";
import { PageTitle, ErrorBox, formatDate } from "./shared/page-ui";
type Part = { id: string; name: string; unit: string; category?: string; code?: string };
type Ticket = {
  id: string;
  name: string;
  unit: string;
  quantity: number;
  applicant?: string;
  status: string;
  reason: string;
  decision?: string;
  partId?: string;
  createdAt: string;
  workOrder: { workOrderNo: string; title: string };
};
type Stock = {
  id: string;
  opening: string;
  part: Part;
  inventoryLocation: { name: string };
  quantityOnHand: number;
  quantityReserved: number;
  reorderLevel: number;
};
type Data = {
  stocks: Stock[];
  requests: Ticket[];
  locations: { id: string; name: string }[];
  categories: { code: string; name: string }[];
  todayStart: string;
  pendingCount: number;
  more: boolean;
  events: Array<{ stock: string; date: string; delta: number; note: string }>;
  usage: Array<{ part: Part; quantity: number }>;
};
const labels: Record<string, string> = {
  WITHDRAWN: "已撤回",
  PENDING: "待审批",
  APPROVED: "已批准",
  REJECTED: "已驳回",
};
const available = (s: Stock) => s.quantityOnHand - s.quantityReserved;
const low = (s: Stock) => available(s) <= s.reorderLevel;
const post = (path: string, body: object) =>
  apiFetch("/inventory/" + path, { method: "POST", body: JSON.stringify(body) });
function input(e: FormEvent<HTMLFormElement>) {
  e.preventDefault();
  const values = Object.fromEntries(new FormData(e.currentTarget));
  return { ...values, quantity: Number(values.quantity) };
}
export function ExtraParts({
  id,
  refresh,
  reserved,
}: {
  id: string;
  refresh: () => void;
  reserved: { id: string; name: string; quantity: number; unit: string }[];
}) {
  const qty = useRef<HTMLInputElement>(null);
  const [data, setData] = useState<{ requests: Ticket[]; parts: Part[] }>();
  const [selected, setSelected] = useState(""),
    [error, setError] = useState<unknown>(),
    [busy, setBusy] = useState(false);
  const load = () =>
    apiFetch<{ requests: Ticket[]; parts: Part[] }>("/inventory/mine/" + id)
      .then(setData)
      .catch(setError);
  useEffect(() => {
    void load();
  }, [id]);
  return (
    <section className="stock-extra">
      <div className="panel-heading">
        <h3>追加配件</h3>
        <button
          className="secondary-button small"
          onClick={() => {
            void load();
            refresh();
          }}
        >
          刷新审批与预留
        </button>
      </div>
      <ErrorBox error={error} />
      <p>
        开工前即可申请。只填写需要增加的数量，管理员批准后点击“刷新审批与预留”，即可按合计数量填报。
      </p>
      {reserved.map((part) => (
        <button
          type="button"
          key={part.id}
          className="secondary-button small"
          disabled={busy || !data?.parts.some((p) => p.id === part.id)}
          onClick={() => {
            setSelected(part.id);
            qty.current?.select();
          }}
        >
          追加 {part.name}（已预留 {part.quantity}
          {part.unit}）
        </button>
      ))}
      {data?.requests.map((r) => (
        <p key={r.id}>
          {r.name} × {r.quantity}
          {r.unit} · {labels[r.status]} {r.decision}
          {r.status === "PENDING" && (
            <button
              className="secondary-button small"
              disabled={busy}
              onClick={async () => {
                if (!window.confirm("确认撤回申请？")) return;
                setBusy(true);
                try {
                  await post("withdraw", { id: r.id });
                  await load();
                } catch (e) {
                  setError(e);
                } finally {
                  setBusy(false);
                }
              }}
            >
              撤回申请
            </button>
          )}
        </p>
      ))}
      <form
        className="stock-form"
        onSubmit={async (e) => {
          const form = e.currentTarget,
            fields = input(e);
          setBusy(true);
          setError(null);
          try {
            await post("request", {
              ...fields,
              workOrderId: id,
              partId: selected === "other" ? undefined : selected,
            });
            form.reset();
            setSelected("");
            await load();
          } catch (err) {
            setError(err);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          配件
          <select required value={selected} onChange={(e) => setSelected(e.target.value)}>
            <option value="">请选择</option>
            {data?.parts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}（{p.unit}）
              </option>
            ))}
            <option value="other">其他（填写目录外配件）</option>
          </select>
        </label>
        {selected === "other" && (
          <>
            <label>
              名称及规格
              <input name="name" maxLength={60} required />
            </label>
            <label>
              单位
              <input name="unit" maxLength={8} placeholder="如：个" required />
            </label>
          </>
        )}
        <label>
          追加数量
          <input
            ref={qty}
            type="number"
            name="quantity"
            min="1"
            max="100000"
            defaultValue="1"
            required
          />
        </label>
        <label>
          用途说明
          <input name="reason" maxLength={300} required />
        </label>
        <button className="primary-button" disabled={busy}>
          提交申请
        </button>
      </form>
      <p>审批通过后请刷新，核对预留数量和实际用量再完工。</p>
    </section>
  );
}
export function InventoryPage() {
  const [data, setData] = useState<Data>(),
    [error, setError] = useState<unknown>(),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const [page, setPage] = useState(1),
    [existingId, setExisting] = useState("");
  const [tab, setTab] = useState(() =>
      new URLSearchParams(window.location.search).get("view") === "requests" ? "审批" : "库存",
    ),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState(""),
    [focus, setFocus] = useState(""),
    [newItem, setNewItem] = useState({ name: "", unit: "" });
  const generation = useRef(0);
  const load = () => {
    const ticket = ++generation.current;
    return apiFetch<Data>(
      "/inventory?view=" +
        (tab === "审批"
          ? "requests"
          : tab === "出入库记录"
            ? "ledger"
            : tab === "消耗统计"
              ? "stats"
              : "stock") +
        "&page=" +
        page,
    )
      .then((r) => {
        if (ticket !== generation.current) return;
        setData(r);
        window.dispatchEvent(new Event("dormfix-stock"));
      })
      .catch((e) => {
        if (ticket === generation.current) setError(e);
      });
  };
  useEffect(() => {
    void load();
    return () => {
      generation.current++;
    };
  }, [tab, page]);
  async function submit(path: string, body: object, msg: string) {
    setBusy(true);
    setError(null);
    setMessage("");
    try {
      await post(path, body);
      setMessage(msg);
      setFocus("");
      setNewItem({ name: "", unit: "" });
      if (path === "register") {
        setExisting("");
        setPage(1);
        setTab("审批");
      } else await load();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }
  if (!data) return error ? <ErrorBox error={error} /> : <p>正在加载库存…</p>;
  const { stocks, events, usage, requests, categories } = data;
  const sorted = [...stocks].sort((a, b) => Number(low(b)) - Number(low(a)));
  const partOptions = Array.from(new Map(stocks.map((s) => [s.part.id, s.part])).values());
  const cat = (p: Part) => categories.find((c) => c.code === p.category)?.name ?? "其他";
  const stockMap = new Map(stocks.map((s) => [s.id, s]));

  const pending = requests.filter((r) => r.status === "PENDING");
  const current = stockMap.get(focus) ?? stocks[0];
  const selected = stockMap.get(focus);
  const register = (name = "", unit = "") => {
    setExisting("");
    setPage(1);
    setNewItem({ name, unit });
    setTab("登记");
    setError(null);
    setMessage("");
  };
  const totals = new Map<string, number>(),
    byCategory = new Map<string, number>();
  for (const u of usage) {
    for (const [map, key] of [
      [totals, u.part.name + "（" + u.part.unit + "）"],
      [byCategory, cat(u.part) + "（" + u.part.unit + "）"],
    ] as const)
      map.set(key, (map.get(key) ?? 0) + u.quantity);
  }
  return (
    <>
      <PageTitle
        eyebrow="维修物料"
        title="库存管理"
        description={
          stocks.length +
          " 条库存记录 · " +
          sorted.filter(low).length +
          " 项需补货 · " +
          data.pendingCount +
          " 份申请待审批"
        }
        actions={
          <button
            className="secondary-button"
            onClick={() => {
              setError(null);
              void load();
            }}
          >
            刷新
          </button>
        }
      />
      <section className="panel stock-page">
        <div className="execution-actions">
          {["库存", "补货提醒", "审批", "登记", "出入库记录", "消耗统计"].map((t) => (
            <button
              key={t}
              className={t === tab ? "primary-button" : "secondary-button"}
              disabled={busy}
              onClick={() => {
                setPage(1);
                setExisting("");
                setTab(t);
                setMessage("");
                setError(null);
                setFocus("");
                setQuery("");
                setFilter("");
                setNewItem({ name: "", unit: "" });
              }}
            >
              {t}
              {t === "审批"
                ? " " + data.pendingCount
                : t === "补货提醒"
                  ? " " + stocks.filter(low).length
                  : ""}
            </button>
          ))}
        </div>
        <ErrorBox error={error} />
        {message && (
          <p className="success-box" role="status">
            {message}
          </p>
        )}
        {["库存", "补货提醒"].includes(tab) && (
          <>
            <div className="stock-form">
              <input
                type="search"
                aria-label="搜索库存"
                placeholder="搜索配件、编号或仓库"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <select
                aria-label="库存类别"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="">全部类别</option>
                {categories.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            {selected && (
              <form
                key={selected.id}
                className="stock-form"
                onSubmit={(e) => {
                  const b = input(e);
                  void submit("adjust", { ...b, stockId: focus }, "库存已更新");
                }}
              >
                <strong>
                  {selected.part.name} · {selected.inventoryLocation.name}
                </strong>
                <label>
                  操作
                  <select name="direction">
                    <option value="IN">补货入库</option>
                    <option value="OUT">其他出库</option>
                  </select>
                </label>
                <label>
                  数量（{selected.part.unit}）
                  <input
                    type="number"
                    name="quantity"
                    required
                    min="1"
                    max="100000"
                    defaultValue={Math.max(1, selected.reorderLevel * 2 - available(selected))}
                  />
                </label>
                <label>
                  原因
                  <input name="note" required maxLength={200} />
                </label>
                <button className="primary-button" disabled={busy}>
                  确认登记
                </button>
                <button type="button" className="secondary-button" onClick={() => setFocus("")}>
                  取消
                </button>
              </form>
            )}
            <p>可用数量等于在库减去预留。达到或低于预警线时，请核对实际到货数量后入库。</p>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    {["配件", "类别", "仓库", "在库", "预留", "可用", "预警线", "操作"].map((t) => (
                      <th key={t}>{t}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sorted
                    .filter(
                      (s) =>
                        (tab === "库存" || low(s)) &&
                        (!filter || filter === s.part.category) &&
                        (s.part.name + s.part.code + s.inventoryLocation.name)
                          .toLowerCase()
                          .includes(query.trim().toLowerCase()),
                    )
                    .map((s) => (
                      <tr key={s.id}>
                        <td>
                          <strong>{s.part.name}</strong>
                        </td>
                        <td>{cat(s.part)}</td>
                        <td>{s.inventoryLocation.name}</td>
                        <td>{s.quantityOnHand}</td>
                        <td>{s.quantityReserved}</td>
                        <td>
                          <span className={"status-badge " + (low(s) ? "red" : "green")}>
                            {available(s)} {s.part.unit}
                            {low(s) ? " · 需补货" : ""}
                          </span>
                        </td>
                        <td>{s.reorderLevel}</td>
                        <td>
                          <button
                            className="secondary-button small"
                            onClick={() => {
                              setFocus(s.id);
                              setMessage("");
                              window.scrollTo(0, 0);
                            }}
                          >
                            出入库
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            {tab === "补货提醒" && !stocks.some(low) && <p>当前库存充足。</p>}
          </>
        )}
        {(tab === "审批" || tab === "出入库记录") && (
          <div className="execution-actions">
            <button
              className="secondary-button"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              上一页
            </button>
            第 {page} 页
            <button
              className="secondary-button"
              disabled={!data.more}
              onClick={() => setPage(page + 1)}
            >
              下一页
            </button>
          </div>
        )}
        {tab === "审批" && (
          <>
            {!requests.length && <p>暂无配件申请。</p>}
            {[...pending, ...requests.filter((r) => r.status !== "PENDING")].map((r) => (
              <article key={r.id}>
                <strong>
                  {r.name} × {r.quantity}
                  {r.unit} · {labels[r.status]}
                </strong>
                <p>
                  {r.applicant} · {r.workOrder.workOrderNo} · {r.workOrder.title} ·{" "}
                  {formatDate(r.createdAt)} · {r.reason}
                </p>
                {r.decision}
                {r.status === "PENDING" &&
                  (() => {
                    const rows = stocks.filter((s) =>
                      r.partId
                        ? s.part.id === r.partId
                        : s.part.name === r.name && s.part.unit === r.unit,
                    );
                    const n = rows.reduce((x, s) => x + available(s), 0);
                    return (
                      <p>
                        可用 {n}
                        {r.unit} · 缺 {Math.max(0, r.quantity - n)}
                        {r.unit}{" "}
                        {rows.map((s) => (
                          <button
                            key={s.id}
                            className="secondary-button small"
                            onClick={() => {
                              setTab("库存");
                              setQuery("");
                              setFilter("");
                              setFocus(s.id);
                              window.scrollTo(0, 0);
                            }}
                          >
                            {s.inventoryLocation.name} · {available(s)} · 补货
                          </button>
                        ))}
                      </p>
                    );
                  })()}
                {r.status === "PENDING" && (
                  <div className="execution-actions">
                    {!r.partId &&
                      !partOptions.some((p) => p.name === r.name && p.unit === r.unit) && (
                        <button
                          className="secondary-button"
                          onClick={() => register(r.name, r.unit)}
                        >
                          登记目录外配件
                        </button>
                      )}
                    <button
                      className="primary-button"
                      disabled={
                        busy ||
                        (!r.partId &&
                          !partOptions.some((p) => p.name === r.name && p.unit === r.unit))
                      }
                      onClick={() =>
                        void submit(
                          "review",
                          {
                            id: r.id,
                            approve: true,
                            partId:
                              r.partId ??
                              partOptions.find((p) => p.name === r.name && p.unit === r.unit)?.id,
                          },
                          "已批准并预留配件",
                        )
                      }
                    >
                      批准并预留
                    </button>
                    <button
                      className="secondary-button"
                      disabled={busy}
                      onClick={() => {
                        const note = window.prompt("请填写驳回原因");
                        if (note?.trim())
                          void submit("review", { id: r.id, approve: false, note }, "申请已驳回");
                      }}
                    >
                      驳回
                    </button>
                  </div>
                )}
              </article>
            ))}
          </>
        )}
        {tab === "登记" && (
          <>
            <h3>配件与仓库建账</h3>
            <select
              aria-label="已有配件"
              value={existingId}
              onChange={(e) => setExisting(e.target.value)}
            >
              <option value="">新增配件或不同规格</option>
              {partOptions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}（{p.unit}）· 新增仓库
                </option>
              ))}
            </select>
            <p>仅登记实际已入库的配件。登记后可返回审批页批准对应申请。</p>
            <form
              className="stock-form"
              key={existingId}
              onSubmit={(e) => void submit("register", input(e), "配件已入库，可审批对应申请。")}
            >
              <label>
                名称与规格
                <input
                  name="name"
                  required
                  maxLength={60}
                  readOnly={!!existingId}
                  defaultValue={partOptions.find((p) => p.id === existingId)?.name ?? newItem.name}
                />
              </label>
              <label>
                单位
                <input
                  name="unit"
                  required
                  maxLength={8}
                  readOnly={!!existingId}
                  defaultValue={partOptions.find((p) => p.id === existingId)?.unit ?? newItem.unit}
                />
              </label>
              <label>
                类别
                <select
                  name="category"
                  defaultValue={partOptions.find((p) => p.id === existingId)?.category ?? ""}
                  required
                >
                  <option value="">请选择</option>
                  {categories
                    .filter(
                      (c) =>
                        !existingId ||
                        c.code === partOptions.find((p) => p.id === existingId)?.category,
                    )
                    .map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                仓库
                <select name="locationId" required>
                  {data.locations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                实际到货数量
                <input name="quantity" type="number" min="1" max="100000" required />
              </label>
              <button disabled={busy} className="primary-button">
                确认登记入库
              </button>
            </form>
          </>
        )}
        {tab === "出入库记录" && (
          <div className="simple-rows">
            {!events.length && <p>暂无记录。</p>}
            {events.map((e, i) => {
              const s = stockMap.get(e.stock);
              return (
                <div key={i}>
                  <strong>
                    {s?.part.name} {e.delta > 0 ? "+" : ""}
                    {e.delta}
                    {s?.part.unit}
                  </strong>
                  <span>
                    {s?.inventoryLocation.name} · {e.note}
                  </span>
                  <small>{formatDate(e.date)}</small>
                </div>
              );
            })}
          </div>
        )}
        {tab === "消耗统计" && (
          <>
            {current && (
              <>
                <h3>近七日在库趋势</h3>
                <select
                  aria-label="选择库存趋势"
                  value={current.id}
                  onChange={(e) => setFocus(e.target.value)}
                >
                  {stocks.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.part.name} · {s.inventoryLocation.name}
                    </option>
                  ))}
                </select>
                <p>按已记录的出入库流水倒推，每日显示日末在库量，今天显示实时数量。</p>
                {Array.from({ length: 7 }, (_, i) => {
                  const end = new Date(Date.parse(data.todayStart) + (i - 5) * 86400000);
                  const qty =
                    current.quantityOnHand -
                    events
                      .filter((e) => e.stock === current.id && new Date(e.date) >= end)
                      .reduce((n, e) => n + e.delta, 0);
                  return [
                    formatDate(new Date(+end - 1).toISOString(), false),
                    qty,
                    +end <= Date.parse(current.opening),
                  ] as const;
                }).map(([date, n, unknown], _, rows) =>
                  unknown ? (
                    <div key={date}>{date} · 无数据</div>
                  ) : (
                    <div className="stock-bar" key={date}>
                      {date}
                      <progress
                        value={Math.max(0, n)}
                        max={Math.max(1, ...rows.map((r) => r[1]))}
                      />
                      {n}
                      {current.part.unit}
                    </div>
                  ),
                )}
              </>
            )}
            {[totals, byCategory].map((map, i) => (
              <section key={i}>
                <h3>{i ? "分类消耗（按单位分别统计）" : "累计维修消耗排行"}</h3>
                {!map.size && <p>尚无维修消耗记录。</p>}
                {Array.from(map)
                  .sort((a, b) => b[1] - a[1])
                  .map(([name, n]) => (
                    <div className="stock-bar" key={name}>
                      {name}
                      <progress value={n} max={Math.max(...map.values())} />
                      {n}
                    </div>
                  ))}
              </section>
            ))}
          </>
        )}
      </section>
    </>
  );
}
