import { pretty } from "./api";

export function RecordFields({record}:{record:Record<string,unknown> | null | undefined}) {
  if (!record) return <p>No record available.</p>;
  const entries=Object.entries(record).filter(([,v])=>v!==null && v!==undefined && typeof v!=="object");
  return <><dl className="record-fields">{entries.map(([k,v])=><div key={k}><dt>{pretty(k.replaceAll("_"," "))}</dt><dd>{typeof v==="boolean"?(v?"Yes":"No"):String(v)}</dd></div>)}</dl>
    <details><summary>Full technical record</summary><pre>{JSON.stringify(record,null,2)}</pre></details></>;
}
