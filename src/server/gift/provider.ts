import { z } from "zod";
import type { Candidate, Idea, Region } from "./ideas";
import type { Reservation } from "./quota";
import type { Currency } from "./budget";

const ranking = z.strictObject({
  choices:z.array(z.string().regex(/^[a-z]{2,16}$/)).min(1).max(4),
  ask:z.enum(["hobby","style","avoid"]),
});
const payload = z.object({choices:z.array(z.object({message:z.object({content:z.string().max(1600)})})).length(1)});
type Why = "unconfigured" | "quota" | "busy" | "offline" | "no_match";
export type Suggestion = {
  ideas:Idea[];
  provider:"openrouter"|"local";
  reason:Why|null;
  question:"hobby"|"style"|"avoid";
};
type Selection = { candidates:Candidate[]; band:number; currency?:Currency; region:Region; turn:number };
type Access = { key?:string; reserve:()=>Promise<Reservation>; request?:typeof fetch };

async function boundedReply(res:Response) {
  const cap = 16_384;
  if (!res.ok || res.redirected || !res.body || Number(res.headers.get("Content-Length")) > cap) {
    await res.body?.cancel().catch(()=>{});
    return null;
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let bytes=0, source="";
  try {
    for (;;) {
      const {done,value} = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > cap) {
        await reader.cancel().catch(()=>{});
        return null;
      }
      source += decoder.decode(value,{stream:true});
    }
    const result = payload.parse(JSON.parse(source + decoder.decode()));
    return ranking.parse(JSON.parse(result.choices[0].message.content));
  } finally { reader.releaseLock(); }
}

// All user input is interpreted locally. The model only ranks a closed vocabulary;
// it cannot supply prices, destination URLs, display strings or actions.
export async function suggest(input:Selection, access:Access):Promise<Suggestion> {
  const { candidates, band, currency, region, turn } = input;
  const display = (row:Candidate):Idea => ({ id:row.id, title:row.title, source:row.source });
  const local = (reason:Why):Suggestion => ({
    provider:"local", reason, ideas:candidates.slice(0,4).map(display),
    question:(["hobby","style","avoid"] as const)[turn % 3],
  });
  if (!candidates.length) return local("no_match");
  if (!access.key) return local("unconfigured");
  const guard = await access.reserve().catch(() => null);
  if (!guard) return local("offline");
  if (!guard.ok) return local(guard.reason);
  try {
    const choices = candidates.map(({id,topic,source}) => ({id,topic,source}));
    const response = await (access.request ?? fetch)("https://openrouter.ai/api/v1/chat/completions", {
      method:"POST", cache:"no-store", redirect:"error", signal:AbortSignal.timeout(5500),
      headers:{Authorization:"Bearer "+access.key,"Content-Type":"application/json"},
      body: JSON.stringify({
        model:"openrouter/free", provider:{max_price:{prompt:0,completion:0,request:0},require_parameters:true},
        max_tokens:220, response_format:{type:"json_object"},
        messages:[
          {role:"system",content:'Rank suitable gifts, prioritising expressed interests and letter matches over general options. Avoid routine duplicates. Return JSON {"choices":["id"],"ask":"hobby"} with 1 to 4 distinct provided ids and ask one of hobby, style, avoid. No other text.'},
          {role:"user",content:JSON.stringify({band,currency,region,choices})},
        ],
      }),
    });
    const answer = await boundedReply(response);
    if (!answer) return local(response.status === 429 ? "quota" : "offline");
    const ids = new Set(answer.choices);
    if (ids.size !== answer.choices.length || answer.choices.some(id=>!candidates.some(c=>c.id===id))) return local("offline");
    const ordered = answer.choices.map(id => candidates.find(c=>c.id===id)!);
    ordered.push(...candidates.filter(c=>!ids.has(c.id)));
    return {provider:"openrouter", reason:null, ideas:ordered.slice(0,4).map(display),question:answer.ask};
  } catch {
    return local("offline");
  } finally {
    await guard.done().catch(()=>{});
  }
}
