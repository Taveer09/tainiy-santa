"use client";

import { useState } from "react";
import type { Bundle, Currency, Money, Replacement } from "../../server/gift/budget";
import type { Locale, Region } from "../../server/gift/ideas";
import type { Suggestion } from "../../server/gift/provider";
import type { CatalogOffer, CatalogResult } from "../../server/market/catalog";
import { api, RequestError } from "../request";
import { labels } from "./copy";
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

function Workshop({roomId, locale}: Required<Props>) {
  const t = labels[locale];
  const [open,setOpen] = useState(false);
  const [busy,setBusy] = useState(false);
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
  async function update(action:"assistant"|"budget", options:{message?:string; skip?:string; reset?:boolean; swap?:Replacement}={}) {
    if (busy) return;
    setError("");
    const history = options.reset ? [] : lines.map(row=>row.text);
    if (options.message) history.push(options.message);
    const rejected = options.reset ? [] : options.skip ? [...new Set([...skips,options.skip])].slice(-24) : skips;
    const entered = options.reset ? "" : amount.trim();
    const minor = entered ? decimal(entered) : null;
    if (entered && (!minor || (group && (currency!==group.currency || minor>group.minor)))) {
      setError(t.badAmount); return;
    }
    if (action==="budget" && !minor && !group) { setError(t.enter); return; }
    const data = { locale, messages:history.slice(-5), rejected, region:reply ? region : undefined,
      limit:minor ? {minor,currency}:undefined, replacement:options.swap };
    setBusy(true);
    try {
      if (action === "assistant") {
        const newReply = await api<Reply>(path+action,"POST",data);
        setReply(newReply);setQuote(null);setSkips(rejected);
        setRegion(newReply.region);
        if (newReply.limit) setCurrency(newReply.limit.currency);
        if (options.reset) {setAmount("");setLines([]);setDraft("");}
        if (options.message) {
          const answer=newReply.ideas.map(i=>i.title).join(" · ");
          setLines([...lines,{text:options.message,answer}].slice(-5));
          setDraft("");
        }
      } else {
        const next = await api<Quote>(path+action,"POST",data);
        if (options.swap && !next.bundles.length) {setError(t.noSwap); return;}
        setQuote(next);
      }
    } catch (e) {
      setError(e instanceof RequestError && e.status===429 ? t.tooMany : e instanceof RequestError &&
        (e.status===400 || e.status===422) ? t.badAmount : t.retry);
    } finally {setBusy(false);}
  }
  const show = () => {
    setOpen(!open);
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
      <h2>{t.heading}</h2>
      <button type="button" aria-expanded={open} onClick={show}>{open ? t.close : t.open}</button>
    </div>
    {open && <>
      <p className="hint" role="status">{busy ? t.working : provider}</p>
      {error && <p role="alert" className="error">{error}</p>}
      {reply && <>
        <p className="hint">{t.notice}</p>
        {group ? <p>{t.room}: <strong>{money(group.minor,group.currency)}</strong></p> : <p>{t.enter}</p>}
        <div className={style.amount}>
          <label>{t.limit}<input inputMode="decimal" maxLength={15} disabled={busy} value={amount}
            placeholder={group ? String(group.minor/100) : "0"}
            onChange={e=>{setAmount(e.target.value);setQuote(null);setError("");}} /></label>
          <label>{t.currency}<select disabled={busy || !!group} value={currency} onChange={e=>{
            setCurrency(e.target.value as Currency);setQuote(null);setError("");
          }}>{["KZT","USD","EUR","RUB"].map(code=><option key={code}>{code}</option>)}</select></label>
          <label>{t.region}<select value={region} disabled={busy} onChange={e=>{setRegion(e.target.value as Region);setQuote(null);}}>
            {(["KZ","RU","US","EU","other"] as const).map(code=><option key={code} value={code}>{t[code]}</option>)}
          </select></label>
        </div>
        {!!lines.length && <div className={style.history} role="log" aria-label={t.short}>
          {lines.slice(-3).map((line,i)=><div className="hint" key={i}><strong>{line.text}</strong>{line.answer}</div>)}
        </div>}
        {!reply.ideas.length && <p>{t.no_match}</p>}
        <ul aria-live="polite">
          {reply.ideas.map(idea=><li key={idea.id} className={style.entry}>
            <div><strong>{idea.title}</strong><small>{t[idea.source]}</small></div>
            <button type="button" aria-label={t.skip+": "+idea.title} className="quiet" disabled={busy}
              onClick={()=>void update("assistant",{skip:idea.id})}>{t.skip}</button>
          </li>)}
        </ul>
        <form className={style.refine} onSubmit={event=>{
          event.preventDefault();void update("assistant",{message:draft.trim()});
        }}>
          <label>{t[reply.question]}<input value={draft} disabled={busy} maxLength={240} placeholder={t.prompt}
            onChange={e=>setDraft(e.target.value)} /></label>
          <button type="submit" className="primary" disabled={busy}>{t.refine}</button>
        </form>
        <div className={style.row}>
          <button type="button" disabled={busy} onClick={()=>void update("budget")}>{t.search}</button>
          <button type="button" className="quiet" disabled={busy} onClick={()=>void update("assistant",{reset:true})}>{t.reset}</button>
        </div>
        {quote && <div className={style.panel} aria-live="polite">
          <h3>{t.offers}</h3>
          <p className="hint">{t.cap}: {money(quote.limit.minor,quote.limit.currency)}</p>
          {quote.status!=="available" && <p>{quote.status==="currency" ? t.unsupported : t[quote.status]}</p>}
          {!quote.bundles.length && ["available","partial"].includes(quote.status) && <p>{t.empty}</p>}
          {quote.bundles.map(group=><div key={group.items.length} className={style.bundle}>
            <ul>{group.items.map(item=><li key={item.key} className={style.entry}>
              {renderPrice(item)}<button type="button" disabled={busy} aria-label={t.skip+": "+item.title} className="quiet"
                onClick={()=>void update("budget",{swap:{keep:group.items.filter(i=>i.key!==item.key).map(i=>i.key),remove:item.key}})}>{t.skip}</button>
            </li>)}</ul>
            {group.unknownDelivery && <p className={style.shipping}>{t.provisional}</p>}
            <strong>{t.total}: {money(group.totalMinor)}</strong> · {t.balance}: {money(group.remainingMinor)}
          </div>)}
          {quote.comparisons.map(offers=><details key={offers[0].key}>
            <summary>{t.compare}: {offers[0].title}</summary>
            <ul>{offers.map(item=><li key={item.key} className={style.entry}>{renderPrice(item)}</li>)}</ul>
          </details>)}
        </div>}
      </>}
    </>}
  </section>;
}
