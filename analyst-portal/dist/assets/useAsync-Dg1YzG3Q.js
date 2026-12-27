import{p as y,r as t,L as g}from"./index-Bncc-__1.js";/**
 * @license lucide-react v0.468.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const b=y("ShieldAlert",[["path",{d:"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z",key:"oel41y"}],["path",{d:"M12 8v4",key:"1got3b"}],["path",{d:"M12 16h.01",key:"1drbdi"}]]);function C(s,l){const[u,r]=t.useState(null),[i,c]=t.useState(!0),[d,n]=t.useState(null),[f,h]=t.useState(0),o=t.useRef(s);o.current=s,t.useEffect(()=>{let e=!0;return c(!0),n(null),o.current().then(a=>{e&&r(a)}).catch(a=>{e&&n(g(a))}).finally(()=>{e&&c(!1)}),()=>{e=!1}},[...l,f]);const S=t.useCallback(()=>h(e=>e+1),[]),p=t.useCallback(e=>r(e),[]);return{data:u,loading:i,error:d,reload:S,setData:p}}export{b as S,C as u};
