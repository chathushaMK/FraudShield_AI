import{p as r}from"./index-Bncc-__1.js";/**
 * @license lucide-react v0.468.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const p=r("Download",[["path",{d:"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4",key:"ih7n3h"}],["polyline",{points:"7 10 12 15 17 10",key:"2ggqvy"}],["line",{x1:"12",x2:"12",y1:"15",y2:"3",key:"1vk2je"}]]),s=e=>{if(e==null)return"";const o=String(e);return/[",\n\r]/.test(o)?`"${o.replace(/"/g,'""')}"`:o};function d(e,o){const t=o.map(n=>s(n.header)).join(","),c=e.map(n=>o.map(a=>s(a.value(n))).join(","));return[t,...c].join(`\r
`)}function i(e,o){const t=new Blob(["\uFEFF",o],{type:"text/csv;charset=utf-8;"}),c=URL.createObjectURL(t),n=document.createElement("a");n.href=c,n.download=e.endsWith(".csv")?e:`${e}.csv`,n.style.display="none",document.body.appendChild(n),n.click(),n.remove(),window.setTimeout(()=>URL.revokeObjectURL(c),1e3)}function u(e,o,t){i(e,d(o,t))}export{p as D,u as e};
