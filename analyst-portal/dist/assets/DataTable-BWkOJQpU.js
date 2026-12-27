import{p as o,j as e,m as r,ab as u}from"./index-Bncc-__1.js";/**
 * @license lucide-react v0.468.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const A=o("ArrowDown",[["path",{d:"M12 5v14",key:"s699le"}],["path",{d:"m19 12-7 7-7-7",key:"1idqje"}]]);/**
 * @license lucide-react v0.468.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const B=o("ArrowUpDown",[["path",{d:"m21 16-4 4-4-4",key:"f6ql7i"}],["path",{d:"M17 20V4",key:"1ejh1v"}],["path",{d:"m3 8 4-4 4 4",key:"11wl7u"}],["path",{d:"M7 4v16",key:"1glfcx"}]]);/**
 * @license lucide-react v0.468.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const D=o("ArrowUp",[["path",{d:"m5 12 7-7 7 7",key:"hav0vg"}],["path",{d:"M12 19V5",key:"x0mq9r"}]]),h={sm:"hidden sm:table-cell",md:"hidden md:table-cell",lg:"hidden lg:table-cell",xl:"hidden xl:table-cell"},w={left:"text-left",right:"text-right",center:"text-center"};function M({columns:i,data:l,rowKey:y,sortBy:g,sortDir:p,onSort:n,onRowClick:d,loading:c,emptyState:j,density:v="comfortable",selectedKey:k,skeletonRows:f=6,caption:x}){const m=v==="compact"?"px-4 py-2":"px-4 py-3",b=c&&l.length===0;return e.jsxs("div",{className:"relative",children:[e.jsx("div",{className:"scrollbar-thin overflow-x-auto",children:e.jsxs("table",{className:"w-full min-w-[640px] border-collapse text-sm",children:[x&&e.jsx("caption",{className:"sr-only",children:x}),e.jsx("thead",{children:e.jsx("tr",{className:"border-b border-slate-200 bg-slate-50/70",children:i.map(t=>{const a=!!(t.sortKey&&n),s=a&&g===t.sortKey,N=s?p==="asc"?D:A:B;return e.jsx("th",{scope:"col","aria-sort":s?p==="asc"?"ascending":"descending":void 0,className:r("whitespace-nowrap px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500",w[t.align??"left"],t.hideBelow&&h[t.hideBelow]),children:a?e.jsxs("button",{type:"button",onClick:()=>n==null?void 0:n(t.sortKey),className:r("inline-flex items-center gap-1 uppercase tracking-wide hover:text-slate-800",s&&"text-slate-800",t.align==="right"&&"flex-row-reverse"),children:[t.header,e.jsx(N,{className:r("h-3.5 w-3.5",!s&&"opacity-40")})]}):t.header},t.key)})})}),e.jsxs("tbody",{className:"divide-y divide-slate-100",children:[b&&Array.from({length:f},(t,a)=>e.jsx("tr",{children:i.map(s=>e.jsx("td",{className:r(m,s.hideBelow&&h[s.hideBelow]),children:e.jsx(u,{className:"h-4 w-full max-w-[120px]"})},s.key))},`sk-${a}`)),!b&&l.map(t=>{const a=y(t);return e.jsx("tr",{onClick:d?()=>d(t):void 0,className:r("transition-colors",d&&"cursor-pointer hover:bg-slate-50",k===a&&"bg-brand-50/60 hover:bg-brand-50"),children:i.map(s=>e.jsx("td",{className:r(m,"align-middle text-slate-700",w[s.align??"left"],s.hideBelow&&h[s.hideBelow],s.className),children:s.render(t)},s.key))},a)})]})]})}),!c&&l.length===0&&j,c&&l.length>0&&e.jsx("div",{className:"pointer-events-none absolute inset-0 bg-white/50","aria-hidden":!0})]})}export{M as D};
