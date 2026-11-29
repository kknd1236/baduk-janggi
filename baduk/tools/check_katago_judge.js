// check_katago_judge.js — KataGo 사활 결과(check_katago.py 의 jsonl 들)를 지금 자료(nk 포함)로 다시 판정 → 남는 것만 까닭(약한 벽)과 함께 (2026-11-28)
//   node docs/baduk/tools/check_katago_judge.js docs/baduk/tools check_results/tsumego_*.jsonl
//   패 문제의 정답은 보지 않음(KataGo 판에 팻감이 없음). nk(우리 풀이로도 패인 틀린 수)도 보지 않음.
const path=require("path"),fs=require("fs");const T=path.resolve(process.argv[2]);
const LD=require(path.join(T,"../../hall/lifedeath.js"));global.window={};require(path.join(T,"../../hall/tsumego_data.js"));
const D=Object.fromEntries(window.TSUMEGO.map(p=>[p.id,p]));const C="ABCDEFGHJKLMNOPQRST",N=19;
const idx=m=>(19-+m.slice(1))*N+C.indexOf(m[0]);
const R={};for(const f of process.argv.slice(3))for(const l of fs.readFileSync(f,"utf8").split("\n"))if(l.startsWith("{")){const r=JSON.parse(l);R[r.id]=r;}
// 벽 단수: 공격 쪽 벽 무리 가운데 바깥 활로 1 이하
function weakWalls(p){const P=LD.parse(p),Rg=new Set(P.region),seen=new Set(),out=[];
 for(let i=0;i<N*N;i++){if(P.board[i]!==P.att||Rg.has(i)||seen.has(i)||P.frame.has(i))continue;const g=LD.groupOf(P.board,i);g.stones.forEach(s=>seen.add(s));
  const o=[...g.libs].filter(l=>!Rg.has(l));if(o.length<=1)out.push(o.map(s=>[s%N,(s/N)|0]));}return out;}
const res={ok:0,flag:[]};
for(const id of Object.keys(R)){const r=R[id],p=D[id];if(!p){res.flag.push([id,"자료에 없음"]);continue;}
 const nk=p.tree.nk||{},iss=[];
 if(!p.ko)for(const[m,v]of Object.entries(r.ok)){if(v<0.5)iss.push(`정답 ${m} 뒤 ${v}`);}
 for(const[m,v]of Object.entries(r.no)){const i=idx(m);if(nk[i])continue;if(v>-0.5)iss.push(`틀린 ${m} 뒤 ${v}`);}
 if(!iss.length){res.ok++;continue;}
 const ww=weakWalls(p);res.flag.push([id,p.level,p.ko?"패":"",iss.join(" · "),ww.length?"벽단수 "+JSON.stringify(ww):""]);}
console.log("판정한 문제",Object.keys(R).length,"맞음",res.ok,"남음",res.flag.length);
for(const f of res.flag)console.log(f.join(" | "));
