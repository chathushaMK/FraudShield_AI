import{c as u,j as e,d as p,a2 as w}from"./index-JSgVwX55.js";/**
 * @license lucide-react v0.468.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const v=u("ArrowDownRight",[["path",{d:"m7 7 10 10",key:"1fmybs"}],["path",{d:"M17 7v10H7",key:"6fjiku"}]]);/**
 * @license lucide-react v0.468.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const g=u("ArrowUpRight",[["path",{d:"M7 7h10v10",key:"1tivn9"}],["path",{d:"M7 17 17 7",key:"1vkiza"}]]);/**
 * @license lucide-react v0.468.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const b=u("Minus",[["path",{d:"M5 12h14",key:"1ays0h"}]]);function y({data:t,strokeColor:d}){if(t.length<2)return null;const a=76,n=28,s=2,o=Math.min(...t),r=Math.max(...t)-o||1,m=t.map((h,i)=>{const l=s+i/(t.length-1)*(a-s*2),c=n-s-(h-o)/r*(n-s*2);return`${l.toFixed(1)},${c.toFixed(1)}`}).join(" ");return e.jsx("svg",{width:a,height:n,viewBox:`0 0 ${a} ${n}`,className:"shrink-0 overflow-visible","aria-hidden":!0,children:e.jsx("polyline",{fill:"none",stroke:d,strokeWidth:"1.75",strokeLinecap:"round",strokeLinejoin:"round",points:m})})}function M({title:t,value:d,icon:a,iconBgClassName:n="bg-brand-50 text-brand-600",change:s,positiveIsGood:o=!0,caption:x,trend:r,badge:m,className:h}){const i=s===void 0||Math.abs(s)<.05,l=(s??0)>0,c=i?!0:l===o,f=i?"bg-slate-100 text-slate-600":c?"bg-emerald-50 text-emerald-700":"bg-red-50 text-red-700",j=i?"#64748b":c?"#16a34a":"#dc2626",k=i?b:l?g:v;return e.jsxs("div",{className:p("card flex flex-col justify-between p-5 transition-shadow hover:shadow-md",h),children:[e.jsxs("div",{className:"flex items-start justify-between gap-3",children:[e.jsxs("div",{className:"min-w-0",children:[e.jsx("p",{className:"text-xs font-medium uppercase tracking-wide text-slate-500",children:t}),e.jsx("p",{className:"num mt-2 text-2xl font-semibold tracking-tight text-slate-900",children:d})]}),e.jsx("div",{className:p("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",n),children:a})]}),e.jsxs("div",{className:"mt-4 flex items-end justify-between gap-2",children:[e.jsxs("div",{className:"flex flex-wrap items-center gap-1.5",children:[s!==void 0&&e.jsxs("span",{className:p("num inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-medium",f),children:[e.jsx(k,{className:"h-3.5 w-3.5","aria-hidden":!0}),w(s)]}),m,x&&e.jsx("span",{className:"text-xs text-slate-500",children:x})]}),r&&r.length>1&&e.jsx(y,{data:r,strokeColor:j})]})]})}export{M as K};
