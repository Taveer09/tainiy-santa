"use client";

import { useId, useRef, useState } from "react";
import type { Bundle, Currency, Money, Replacement } from "../../server/gift/budget";
import type { Locale, Region } from "../../server/gift/ideas";
import type { Suggestion } from "../../server/gift/provider";
import type { CatalogOffer, CatalogResult } from "../../server/market/catalog";
import { api, RequestError } from "../request";
import { labels } from "./copy";
import { Sprite } from "../scene";
import style from "./assistant.module.css";

type Props = { roomId: string; locale?: Locale };
type Reply = Suggestion & { limit: Money|null; groupLimit: Money|null; region:Region };
type Quote = { status: CatalogResult["status"]; limit:Money; bundles:Bundle[]; comparisons:CatalogOffer[][] };
type Line = { text:string; answer:string };

const decimal = (value:string) => {
  const match = /^([0-9]{1,10})(?:[.,](\d{1,2}))?$/.exec(value.trim().replace(/\s/g,""));
  if (!match) return null;
  const minor = Number(match[1])*100 + Number((match[2] ?? "").padEnd(2,"0"));
  return minor > 0 && minor <= 100_000_000_000 ? minor : null;
};

export default function GiftAssistant({roomId, locale="ru"}: Props) {
  return <Workshop key={locale + roomId} roomId={roomId} locale={locale} />;
}

const stamps = ["gift", "tree", "star", "flake"] as const;

function WorkbenchMark() {
  return <svg className={style.mark} viewBox="0 0 39 29" shapeRendering="crispEdges" aria-hidden="true">
    <path fill="#573642" d="M1 26h37v2H1z"/>
    <path fill="#317c64" d="M3 10h17v14H3zM2 7h19v4H2z"/>
    <path fill="#59b390" d="M2 7h19v3H2zM3 11h2v13H3z"/>
    <path fill="#edb252" d="M6 3h4v1h3V3h4v4H6zm4 4h3v17h-3z"/>
    <path fill="#db4a39" d="M20 14h15v10H20zM19 11h17v4H19z"/>
    <path fill="#922836" d="M20 15h15v1H20zm12 1h3v8h-3z"/>
    <path fill="#ffdf97" d="M26 11h3v13h-3zM22 7h4v1h3V7h4v4H22z"/>
    <path fill="var(--amber)" d="M34 1h1v2h2v1h-2v2h-1V4h-2V3h2zM23 3h2v2h-2zM1 24h37v2H1z"/>
  </svg>;
}

function Workshop({roomId, locale}: Required<Props>) {
  const t = labels[locale];
  const [open,setOpen] = useState(false);
  const [working,setWorking] = useState<"assistant"|"budget">();
  const busy = !!working;
  const panelId = useId();
  const promptRef = useRef<HTMLInputElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [error,setError] = useState("");
  const [reply,setReply] = useState<Reply|null>(null);
  const [quote,setQuote] = useState<Quote|null>(null);
  const [draft,setDraft] = useState("");
  const [lines,setLines] = useState<Line[]>([]);
  const [skips,setSkips] = useState<string[]>([]);
  const [amount,setAmount] = useState("");
  const [currency,setCurrency] = useState<Currency>("KZT");
  const [region,setRegion] = useState<Region>("KZ");
  const money = (minor:number, code:Currency=currency) => new Intl.NumberFormat(locale, {
    style:"currency", currency:code, minimumFractionDigits:0,maximumFractionDigits:2,
  }).format(minor / 100);
  const group = reply?.groupLimit;
  const path = "rooms/"+roomId+"/";
  const canShop = currency === "KZT" && region === "KZ";
  const minor = amount.trim() ? decimal(amount) : group?.minor ?? null;
  const badAmount = !!amount.trim() && (!minor || !!(group && minor>group.minor));
  const filterChanged = reply && ((reply.limit?.minor ?? null) !== minor || reply.region !== region ||
    (!!reply.limit && reply.limit.currency !== currency));
  const clearResult = () => { setQuote(null); setError(""); setConfirmReset(false); };
  async function update(action:"assistant"|"budget", options:{message?:string; skip?:string; reset?:boolean; swap?:Replacement}={}) {
    if (busy) return;
    setError(""); setConfirmReset(false);
    const history = options.reset ? [] : lines.map(row=>row.text);
    if (options.message) history.push(options.message);
    const rejected = options.reset ? [] : options.skip ? [...new Set([...skips,options.skip])].slice(-24) : skips;
    const entered = options.reset ? "" : amount.trim();
    const minor = entered ? decimal(entered) : null;
    if (entered && (!minor || (group && (currency!==group.currency || minor>group.minor)))) {
      setError(t.badAmount); return;
    }
    if (action==="budget" && !minor && !group) { setError(t.enter); return; }
    const data = { locale, messages:history.slice(-5), rejected, region:reply && !options.reset ? region : undefined,
      limit:minor ? {minor,currency}:undefined, replacement:options.swap };
    setWorking(action);
    try {
      if (action === "assistant") {
        const newReply = await api<Reply>(path+action,"POST",data);
        setReply(newReply);setQuote(null);setSkips(rejected);
        setRegion(newReply.region);
        if (newReply.limit) setCurrency(newReply.limit.currency);
        else if (options.reset) setCurrency("KZT");
        if (options.reset) {setAmount("");setLines([]);setDraft("");}
        if (options.message) {
          const answer=newReply.ideas.map(i=>i.title).join(" · ");
          setLines([...lines,{text:options.message,answer}].slice(-5));
          setDraft("");
        }
      } else {
        const next = await api<Quote>(path+action,"POST",data);
        if (options.swap && !next.bundles.length) {
          setError(next.status === "unavailable" ? t.oldOffer : t.noSwap); return;
        }
        setQuote(next);
      }
    } catch (e) {
      const code = e instanceof RequestError ? e.status : 0;
      if (action === "budget" && !options.swap) setQuote(null);
      setError(!navigator.onLine ? t.noConnection : [401,403,404,409,410].includes(code) ? t.noAccess :
        code === 429 ? t.tooMany : code === 422 ? t.enter : code === 400 ? t.badAmount :
        options.swap ? t.oldOffer : t.retry);
    } finally {setWorking(undefined);}
  }
  const show = () => {
    setOpen(!open); setConfirmReset(false);
    if (!open && !reply && !busy) void update("assistant");
  };
  const provider = !reply ? "" : reply.provider==="openrouter" ? t.online :
    reply.reason==="quota" ? t.quota : reply.reason==="busy" ? t.busy : reply.reason==="offline" ? t.offline : t.local;
  const renderPrice = (p:CatalogOffer) => <div>
    <a href={p.url} rel="noreferrer" target="_blank">{p.title} ↗</a>
    <small>{p.marketplace} · {money(p.priceMinor)}</small>
    {p.deliveryMinor===null ? <small className={style.shipping}>{t.unknown}</small> :
      <small>{t.shipping}: {money(p.deliveryMinor)}</small>}
  </div>;
  return <section className={"composer "+style.panel} aria-label={t.heading}>
    <div className={style.row}>
      <h2><WorkbenchMark />{t.heading}</h2>
      <button type="button" className={open ? "quiet" : "primary"} aria-controls={panelId}
        aria-expanded={open} onClick={show}>{open ? t.close : t.open}</button>
    </div>
    {!open && <p className="hint">{t.intro}</p>}
    <div id={panelId} hidden={!open} className={style.workbench}>
      <div className={style.row}>
        <p className="hint" role="status" aria-busy={working === "assistant"}
          data-kind={reply?.provider === "openrouter" ? "ok" : "info"}>
          {working === "assistant" ? t.working : provider}
        </p>
        {group && <small>{t.room}: <strong>{money(group.minor,group.currency)}</strong></small>}
      </div>
      {!reply && error && <div className={style.row}>
        <p role="alert" className="error">{error}</p>
        <button type="button" onClick={() => void update("assistant")}>{t.tryAgain}</button>
      </div>}
      {reply && <>
        <div className={style.ideas}>
          <h3>{t.suggestion}</h3>
          {!reply.ideas.length && <p>{t.no_match}</p>}
          <ul aria-live="polite" className={style.rack}>
            {reply.ideas.map((idea,index)=><li key={idea.id} className={style.entry}>
              <span className={style.number} aria-hidden="true">
                <Sprite name={stamps[index % stamps.length]} />
                {String(index + 1).padStart(2,"0")}
              </span>
              <div><strong>{idea.title}</strong><small>{t[idea.source]}</small></div>
              <button type="button" aria-label={t.skip+": "+idea.title} className="quiet" disabled={busy}
                onClick={()=>void update("assistant",{skip:idea.id})}>{t.skip}</button>
            </li>)}
          </ul>
          {!!lines.length && <div className={style.history} role="log" aria-label={t.short}>
            {lines.slice(-3).reverse().map((line,i)=><div className="hint" key={i}><strong>{line.text}</strong>{line.answer || t.no_match}</div>)}
          </div>}
          <form className={style.refine} onSubmit={event=>{
            event.preventDefault();
            if (draft.trim() || filterChanged) void update("assistant",{message:draft.trim()});
          }}>
            <label>{t[reply.question]}<input ref={promptRef} value={draft} disabled={busy} maxLength={240} placeholder={t.prompt}
              aria-describedby={panelId + "-scope"} onChange={e=>{setDraft(e.target.value); setConfirmReset(false);}} /></label>
            <button type="submit" className="primary" disabled={busy || (!draft.trim() && !filterChanged)}>
              {filterChanged && !draft.trim() ? t.refreshIdeas : t.refine}
            </button>
          </form>
          {!lines.length && <div role="group" aria-label={t.prompts} className={style.prompts}>
            {([t.books,t.art,t.games]).map(text => <button key={text} type="button" disabled={busy || !!draft.trim()}
              onClick={() => {setDraft(text); promptRef.current?.focus();}}>{text}</button>)}
          </div>}
          <p className="hint" id={panelId+"-scope"}>{t.chatInfo} {t.notice}</p>
        </div>

        <div className={style.till}>
          <div className={style.shopping}>
            <h3>{t.shop}</h3>
            <p className="hint" id={panelId+"-cap"}>{group ? t.capInfo : t.enter}</p>
            <div className={style.amount}>
              <label>{t.limit}<input inputMode="decimal" maxLength={15} disabled={busy} value={amount}
                aria-describedby={panelId+"-cap"} aria-invalid={badAmount} placeholder={group ? String(group.minor/100) : "0"}
                onChange={e=>{setAmount(e.target.value);clearResult();}} /></label>
              <label>{t.currency}<select disabled={busy || !!group} value={currency} onChange={e=>{
                setCurrency(e.target.value as Currency);clearResult();
              }}>{["KZT","USD","EUR","RUB"].map(code=><option key={code}>{code}</option>)}</select></label>
              <label>{t.region}<select value={region} disabled={busy} onChange={e=>{setRegion(e.target.value as Region);clearResult();}}>
                {(["KZ","RU","US","EU","other"] as const).map(code=><option key={code} value={code}>{t[code]}</option>)}
              </select></label>
            </div>
            {group && group.currency === currency && minor && !badAmount && (
              <div className={style.cap}>
                <span>{t.limit}: <bdi>{money(minor)}</bdi></span>
                <meter aria-label={t.room} min={0} max={group.minor} value={minor}
                  aria-valuetext={money(minor) + " / " + money(group.minor)} />
              </div>
            )}
            {!canShop && <p className="hint">{t.currencyNotice}</p>}
            {error && <p role="alert" className="error">{error}</p>}
            <div className={style.row}>
              <button type="button" disabled={busy || !canShop} aria-busy={working === "budget"}
                onClick={()=>void update("budget")}>{working === "budget" ? t.offersBusy : t.search}</button>
              <button type="button" className="quiet" hidden={confirmReset} disabled={busy}
                onClick={()=> (draft || lines.length || skips.length || amount || quote || filterChanged)
                  ? setConfirmReset(true) : void update("assistant",{reset:true})}>{t.reset}</button>
            </div>
            {confirmReset && <div className="confirm" onKeyDown={e=>{ if (e.key==="Escape") setConfirmReset(false); }}>
              <p>{t.resetAsk}</p>
              <div className="room-actions">
                <button type="button" onClick={()=>setConfirmReset(false)}>{t.cancel}</button>
                <button type="button" onClick={()=>void update("assistant",{reset:true})}>{t.reset}</button>
              </div>
            </div>}
          </div>
          {quote && <div className={style.receipt} aria-live="polite">
            <h3>{t.offers}</h3>
            <p className="hint">{t.cap}: {money(quote.limit.minor,quote.limit.currency)}</p>
            {quote.status!=="available" && <p>{quote.status==="currency" ? t.unsupported : t[quote.status]}</p>}
            {!quote.bundles.length && ["available","partial"].includes(quote.status) && <p>{t.empty}</p>}
            {!!quote.bundles.length && <p className="hint">{t.beforeDelivery}</p>}
            {quote.bundles.map(group=><div key={group.items.length} className={style.bundle}>
              <ul>{group.items.map(item=><li key={item.key} className={style.entry}>
                {renderPrice(item)}<button type="button" disabled={busy} aria-label={t.skip+": "+item.title} className="quiet"
                  onClick={()=>void update("budget",{swap:{keep:group.items.filter(i=>i.key!==item.key).map(i=>i.key),remove:item.key}})}>{t.skip}</button>
              </li>)}</ul>
              {group.unknownDelivery && <p className={style.shipping}>{t.provisional}</p>}
              <div className={style.row}>
                <strong>{t.total}: <bdi>{money(group.totalMinor)}</bdi></strong>
                <span>{t.balance}: <bdi>{money(group.remainingMinor)}</bdi></span>
              </div>
              <meter aria-label={t.total} min={0} max={quote.limit.minor} value={group.totalMinor}
                aria-valuetext={money(group.totalMinor) + " / " + money(quote.limit.minor)} />
            </div>)}
            {quote.comparisons.map(offers=><details key={offers[0].key}>
              <summary>{t.compare}: {offers[0].title}</summary>
              <ul>{offers.map(item=><li key={item.key} className={style.entry}>{renderPrice(item)}</li>)}</ul>
            </details>)}
          </div>}
        </div>
      </>}
    </div>
  </section>;
}
