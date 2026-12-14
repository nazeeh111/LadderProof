'use strict';
// Display numbers are approximate; design, bounds and certificates remain exact JSON strings.
const $ = id => document.getElementById(id);
const state = {design:null, certificate:null, baseline:null, revision:0, job:null, pending:false, loading:false, chart:'transfer'};
const clone = value => JSON.parse(JSON.stringify(value));
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const fraction = raw => {
  if (!/^[+]?(?:[0-9]+(?:\.[0-9]{1,12})?|[0-9]+\/[0-9]+)$/.test(raw)) throw Error('Use a positive integer, decimal or fraction.');
  if (raw.includes('/')) { const [n,d]=raw.split('/').map(BigInt); if(!d) throw Error('A denominator cannot be zero.'); return [n,d]; }
  const [a,b='']=raw.split('.'); return [BigInt(a+b),10n**BigInt(b.length)];
};
const gcd = (a,b) => { while(b){const t=b;b=a%b;a=t;} return a; };
const exact = (n,d) => { const g=gcd(n,d); return d/g===1n ? String(n/g) : `${n/g}/${d/g}`; };
const num = raw => { const p=String(raw).split('/'); return Number(p[0])/(p.length===2?Number(p[1]):1); };
const display = raw => {const n=num(raw);return n===0?'0':Math.abs(n)<.0001||Math.abs(n)>100000?n.toExponential(5):n.toPrecision(6).replace(/(\.\d*?[1-9])0+$|\.0+$/,'$1');};
function message(text,error=false){$('status').textContent=text;$('status').classList.toggle('error',error);}
async function request(path,data,raw=false){const response=await fetch(path,{method:data===undefined?'GET':'POST',headers:data===undefined?{}:{'Content-Type':'application/json'},body:data===undefined?undefined:raw?data:JSON.stringify(data),cache:'no-store'}); const result=await response.json();if(!response.ok){const error=Error(result.error||`Request failed (${response.status}).`);error.status=response.status;throw error;}return result;}
function controls(){const busy=state.pending||state.loading;$('catalog-open').disabled=busy;$('catalog-save').disabled=busy||!catalogState.request;$('catalog-search').disabled=busy;$('catalog-choose').disabled=busy;$('catalog-cancel').hidden=!state.pending;$('analyze').disabled=!state.design||busy;$('cancel').hidden=!busy;$('save-design').disabled=!state.design||state.loading;$('compare').disabled=!state.baseline||!state.certificate||busy;$('export-certificate').disabled=!state.certificate||busy;$('baseline').disabled=!state.certificate||busy;$('title').disabled=!state.design;$('vref').disabled=!state.design;for(const button of document.querySelectorAll('[data-tolerance]'))button.disabled=!state.design;}
function hideResult(){state.certificate=null;$('result-content').hidden=true;$('empty').hidden=false;$('result-heading').textContent='Awaiting complete analysis';$('result-state').textContent='No certificate';$('result-state').className='badge';$('comparison').hidden=true;controls();}
let catalogFocus=null;
function beginCatalogFocus(origin){
  if(catalogFocus)catalogFocus.stop();
  if(document.activeElement!==origin)return null;
  const token={moved:false,origin,listener:null,activity:null,stop(){document.removeEventListener('focusin',this.listener);document.removeEventListener('pointerdown',this.activity,true);document.removeEventListener('keydown',this.activity,true);if(catalogFocus===this)catalogFocus=null;}};
  token.listener=event=>{if(event.target!==token.origin&&event.target!==document.body)token.moved=true;};
  token.activity=()=>{token.moved=true;};
  document.addEventListener('focusin',token.listener);document.addEventListener('pointerdown',token.activity,true);document.addEventListener('keydown',token.activity,true);catalogFocus=token;return token;
}
function finishCatalogFocus(token,target){
  if(!token)return;const canFocus=!token.moved&&(document.activeElement===document.body||document.activeElement===token.origin)&&document.hasFocus();token.stop();if(canFocus)target.focus();
}
function cancelWork(text){
  if(state.pending&&catalogFocus)catalogFocus.stop();
  if(state.pending&&(state.operation==='catalog'||state.operation==='choose'))$('catalog-status').textContent='Computation cancelled or superseded. No new conclusion was produced.';
  state.revision++;if(state.loading&&state.design)$('bits').value=String(state.design.bits);state.loading=false;const old=state.job;state.job=null;state.pending=false;if(old) request(`/api/jobs/${old}/cancel`,{}).catch(()=>{});controls();message(text);
}
function invalidate(text='Changed. Analyze every corner to refresh the result.'){cancelWork(text);hideResult();schematic();resources();}
function beginLoading(text){cancelWork(text);state.loading=true;controls();return state.revision;}
function acceptDesign(d){if(state.baseline&&state.baseline.design.bits!==d.bits){state.baseline=null;$('baseline-note').textContent='New bit count. Keep a complete result to start a comparison.';}invalidate();loadDesign(d);}
function loadingFailure(revision,error){if(revision!==state.revision)return;state.loading=false;if(state.design)$('bits').value=String(state.design.bits);controls();message(error.message,true);}
function designFromEditor(){ if(!state.design)throw Error('No design is loaded.');const d=clone(state.design);d.title=$('title').value;d.vref=$('vref').value.trim();for(const input of document.querySelectorAll('[data-part]')) d.resistors[Number(input.dataset.part)][input.dataset.field]=input.value.trim();return d; }
function resources(){if(!state.design)return;let uncertain=0;for(const r of state.design.resistors){try{const [a,b]=fraction(r.min),[c,d]=fraction(r.max);if(a*d!==c*b)uncertain++;}catch{uncertain++;}}$('resources').textContent=`${state.design.resistors.length} independent resistors · ${2**uncertain} corners\n${2**state.design.bits} codes · ${2**state.design.bits-1} adjacent transitions · 30 s limit`;}
function loadDesign(d){state.design=clone(d);$('bits').value=String(d.bits);$('title').value=d.title;$('vref').value=d.vref;const body=$('resistor-rows');body.replaceChildren();d.resistors.forEach((r,index)=>{const row=document.createElement('tr');const label=document.createElement('td');label.className='part';const name=document.createElement('span');name.textContent=r.id;const role=document.createElement('small');role.textContent=r.id.startsWith('B')?'branch':r.id==='T'?'terminal':'series';label.append(name,role);row.append(label);for(const field of ['nominal','min','max']){const cell=document.createElement('td');const input=document.createElement('input');input.value=r[field];input.maxLength=80;input.spellcheck=false;input.dataset.part=index;input.dataset.field=field;input.setAttribute('aria-label',`${r.id} ${field==='min'?'minimum':field==='max'?'maximum':'nominal'} resistance in ohms`);input.addEventListener('input',()=>{state.design=designFromEditor();invalidate();});cell.append(input);row.append(cell);}body.append(row);});resources();schematic();controls();}
async function defaults(bits){const revision=beginLoading('Preparing the new ladder…');$('bits').value=String(bits);try{const d=await request('/api/design',{bits,tolerance:'1/100',vref:$('vref').value.trim()});if(revision!==state.revision)return;acceptDesign(d);message('Ready. All bounds are ±1%; edit any resistor independently.');}catch(error){loadingFailure(revision,error);}}
async function run(operation,payload,onComplete){
  if(state.loading){message('A design or certificate is loading. Wait, cancel, or edit to keep the current design.');return;}
  if(state.pending){message('A computation is already running. Cancel it or wait.',true);return;}
  catalogState.revision++;
  const revision=state.revision;state.pending=true;state.operation=operation;controls();message(operation==='verify'?'Verifying every imported corner independently…':operation==='compare'?'Independently verifying both comparison certificates…':operation==='catalog'?'Searching the finite catalog in exact cost order…':operation==='choose'?'Independently verifying the selected certificate…':'Enumerating all corners and adjacent transitions with exact arithmetic…');
  let identifier=null;
  try{let started;for(let attempt=0;attempt<10;attempt++){if(revision!==state.revision)return;try{started=await request('/api/jobs',{operation,...payload});break;}catch(error){if(error.status!==409||attempt===9)throw error;await pause(150);}}identifier=started.id;if(revision!==state.revision){await request(`/api/jobs/${identifier}/cancel`,{});return;}state.job=identifier;
    while(true){await pause(200);if(revision!==state.revision)return;const job=await request(`/api/jobs/${identifier}`);if(revision!==state.revision)return;if(job.state==='running')continue;state.job=null;state.pending=false;controls();if(job.state!=='complete')throw Error(job.error||'No complete result was produced.');onComplete(job.result);break;}
  }catch(error){if(revision===state.revision){state.job=null;state.pending=false;controls();message(error.message,true);if(operation==='catalog'||operation==='choose'){$('catalog-status').textContent=`Could not complete: ${error.message}`;finishCatalogFocus(catalogFocus,$('catalog-search'));}}}
}
function download(value,name){const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)+'\n'],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function readJSONText(file){if(!file)throw Error('No file selected.');if(file.size>1048576)throw Error('JSON files must be at most 1 MiB.');return file.text();}
function svgNode(tag,attrs={},text){const node=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [key,value]of Object.entries(attrs))node.setAttribute(key,String(value));if(text!==undefined)node.textContent=String(text);return node;}
function schematic(){if(!state.design)return;const d=state.design,n=d.bits,w=110*n+100;const svg=svgNode('svg',{viewBox:`0 0 ${w} 248`,role:'img','aria-label':`${n}-bit R-2R ladder. Output at B0, ${n} branches, ${n-1} series resistors and a grounded terminal.`});svg.append(svgNode('title',{},'Fixed ideal R-2R voltage topology'));const values=new Map((state.certificate?.results.worst_transition.resistors||d.resistors.map(r=>({id:r.id,value:r.nominal}))).map(r=>[r.id,r.value]));const text=(x,y,t,size=12)=>svg.append(svgNode('text',{x,y,'font-size':size,'text-anchor':'middle'},t));const line=(x1,y1,x2,y2)=>svg.append(svgNode('line',{x1,y1,x2,y2,class:'wire'}));text(w/2,22,state.certificate?'Attaining witness resistances / Ω':'Nominal resistances / Ω');line(20,70,70,70);text(38,58,'Vout');for(let i=0;i<n;i++){const x=70+110*i;svg.append(svgNode('circle',{cx:x,cy:70,r:3.5,class:'node'}));line(x,70,x,95);svg.append(svgNode('rect',{x:x-9,y:95,width:18,height:43,class:'r'}));line(x,138,x,160);svg.append(svgNode('circle',{cx:x,cy:175,r:15,class:'r'}));text(x,179,`b${i}`);text(x+32,113,`B${i}`,11);text(x,207,`${values.get(`B${i}`)} Ω`,10);text(x,226,'0 / Vref',10);if(i<n-1){line(x,70,x+35,70);svg.append(svgNode('rect',{x:x+35,y:61,width:40,height:18,class:'r'}));line(x+75,70,x+110,70);text(x+55,45,`S${i} · ${values.get(`S${i}`)} Ω`,10);}}const x=70+110*(n-1);line(x,70,x+70,70);line(x+70,70,x+70,95);svg.append(svgNode('rect',{x:x+61,y:95,width:18,height:43,class:'r'}));line(x+70,138,x+70,165);line(x+55,165,x+85,165);line(x+60,171,x+80,171);line(x+65,177,x+75,177);text(x+70,207,`T · ${values.get('T')} Ω`,10);$('schematic').replaceChildren(svg);}
function plot(){if(!state.certificate)return;const c=state.certificate,steps=state.chart==='steps';const data=steps?c.results.steps:c.results.codes;const W=720,H=258,left=96,right=20,top=20,bottom=45;const innerW=W-left-right,innerH=H-top-bottom;const minima=data.map(d=>num(d.min)),maxima=data.map(d=>num(d.max));let low=Math.min(0,...minima),high=Math.max(...maxima,steps?num(c.design.vref)/(2**c.design.bits):num(c.design.vref));if(high===low)high=low+1;const pad=(high-low)*.07;high+=pad;if(low<0)low-=pad;const x=i=>left+i*innerW/Math.max(1,data.length-1),y=v=>top+(high-v)*innerH/(high-low);const svg=svgNode('svg',{viewBox:`0 0 ${W} ${H}`,role:'img','aria-label':steps?'Exact lower and upper same-assignment adjacent voltage steps, displayed approximately in volts':'Code voltage interval bounds and nominal transfer, displayed approximately in volts'});svg.append(svgNode('title',{},steps?'Same resistor assignment adjacent steps':'Complete code voltage ranges'));for(let i=0;i<=4;i++){const v=low+(high-low)*i/4,Y=y(v);svg.append(svgNode('line',{x1:left,y1:Y,x2:W-right,y2:Y,class:'grid'}),svgNode('text',{x:left-9,y:Y+3,'text-anchor':'end'},display(v)));}svg.append(svgNode('text',{x:left,y:11},steps?'Step / V':'Vout / V'));if(low<0)svg.append(svgNode('line',{x1:left,y1:y(0),x2:W-right,y2:y(0),class:'zero'}));const ticks=[0,Math.round((data.length-1)/4),Math.round((data.length-1)/2),Math.round(3*(data.length-1)/4),data.length-1];for(const i of new Set(ticks)){svg.append(svgNode('text',{x:x(i),y:H-25,'text-anchor':'middle'},steps?`${i}→${i+1}`:i));}svg.append(svgNode('text',{x:left+innerW/2,y:H-6,'text-anchor':'middle'},steps?'Input-code transition / decimal':'Input code / decimal'));if(steps){data.forEach((d,i)=>{const path=svgNode('line',{x1:x(i),x2:x(i),y1:y(num(d.min)),y2:y(num(d.max)),stroke:'#6caa8d','stroke-width':data.length<10?10:4});path.append(svgNode('title',{},`${d.from}→${d.to}: ${d.min} to ${d.max} V`));svg.append(path,svgNode('circle',{cx:x(i),cy:y(num(d.min)),r:2.5,fill:'#006c67'}));});const ideal=num(c.design.vref)/(2**c.design.bits);svg.append(svgNode('line',{x1:left,x2:W-right,y1:y(ideal),y2:y(ideal),class:'nominal','stroke-dasharray':'5 4'}));}else{const points=maxima.map((v,i)=>`${x(i)},${y(v)}`).concat(minima.map((v,i)=>`${x(i)},${y(v)}`).reverse()).join(' ');svg.append(svgNode('polygon',{points,class:'band'}));const nominal=c.results.nominal.map((v,i)=>`${x(i)},${y(num(v))}`).join(' ');svg.append(svgNode('polyline',{points:nominal,class:'nominal'}));data.forEach((d,i)=>{const dot=svgNode('circle',{cx:x(i),cy:y(num(c.results.nominal[i])),r:2.2,fill:'#006c67'});dot.append(svgNode('title',{},`Code ${d.code}: ${d.min} to ${d.max} V; nominal ${c.results.nominal[i]} V`));svg.append(dot);});}const worst=c.results.worst_transition;const i=worst.from;const highlight=svgNode('circle',{cx:x(i),cy:y(steps?num(worst.step):num(worst.from_voltage)),r:4,fill:'#a74320'});highlight.append(svgNode('title',{},'Global minimum transition witness'));svg.append(highlight);$('plot').replaceChildren(svg);$('plot-note').textContent=steps?'Each green vertical range bounds a step with the same resistor assignment for both codes. Dashed line: ideal Vref / 2ⁿ. Orange point: global minimum. Plot labels are approximate.':'Green area: complete code-voltage ranges. Solid line: nominal transfer. Orange point: the start voltage of the attaining transition witness. Plot labels are approximate.';const rows=$('bound-rows');rows.replaceChildren();data.forEach(d=>{const tr=document.createElement('tr');for(const value of [steps?`${d.from} → ${d.to}`:d.code,d.min,d.max]){const td=document.createElement('td');td.textContent=value;tr.append(td);}rows.append(tr);});}
function showCertificate(c,verified=false){state.certificate=clone(c);$('result-content').hidden=false;$('empty').hidden=true;$('result-heading').textContent='Complete interval bound';$('result-state').textContent=verified?'Independently verified':'Complete enumeration';$('result-state').className='badge'+(verified?' verified':'');const r=c.results,w=r.worst_transition;const strictly=num(w.step)>0;const verdict=$('verdict');verdict.classList.toggle('decreasing',!r.nondecreasing);verdict.textContent=r.nondecreasing?(strictly?'Every adjacent step is positive across the entire admitted resistor box.':'Every adjacent step is nonnegative across the admitted resistor box. A zero step permits equal outputs.'):'A decreasing step is possible inside this resistor box. The assignment below attains the global minimum.';$('min-step').textContent=display(w.step);$('transition').textContent=`${w.from} → ${w.to}`;$('corners').textContent=c.corner_count.toLocaleString();$('exact-min').textContent=w.step+' V';const binary=value=>value.toString(2).padStart(c.design.bits,'0');$('binary-transition').textContent=`${binary(w.from)} → ${binary(w.to)} · b0…b${c.design.bits-1} · corner ${w.corner}`;const voltage=$('witness-voltages');voltage.replaceChildren();for(const [label,value]of [['From',w.from_voltage],['To',w.to_voltage],['DNL / ideal LSB',w.dnl_lsb]]){const span=document.createElement('span');span.textContent=`${label}: ${value}${label==='DNL / ideal LSB'?'':' V'}`;voltage.append(span);}const parts=$('witness-parts');parts.replaceChildren();for(const r of w.resistors){const part=document.createElement('div');part.className='witness-part';const id=document.createElement('strong');id.textContent=r.id;part.append(id,document.createTextNode(r.value+' Ω'));parts.append(part);}controls();schematic();plot();message(verified?`Verified independently: every one of ${c.corner_count.toLocaleString()} corners and ${c.results.steps.length} transitions recomputed.`:`Complete: ${c.corner_count.toLocaleString()} corners and ${c.results.steps.length} transitions checked. Export the exact certificate or keep a comparison baseline.`);}
$('bits').addEventListener('change',()=>defaults(Number($('bits').value)));for(const id of ['title','vref'])$(id).addEventListener('input',()=>{if(state.design){state.design=designFromEditor();invalidate();}});
for(const button of document.querySelectorAll('[data-tolerance]'))button.addEventListener('click',()=>{try{const d=designFromEditor();const [tn,td]=fraction(button.dataset.tolerance);for(const r of d.resistors){const [n,den]=fraction(r.nominal);r.min=exact(n*(td-tn),den*td);r.max=exact(n*(td+tn),den*td);}invalidate('All bounds changed. Analyze again to establish the new bound.');loadDesign(d);}catch(error){message(error.message,true);}});
$('analyze').addEventListener('click',()=>{if(state.loading||state.pending)return;try{const d=designFromEditor();run('analyze',{design:d},c=>{acceptDesign(c.design);showCertificate(c);});}catch(error){message(error.message,true);}});
$('cancel').addEventListener('click',()=>cancelWork('Cancelled. Current design and any existing certificate retained.'));
$('save-design').addEventListener('click',async()=>{if(state.loading)return;const revision=state.revision;try{const d=await request('/api/validate',{design:designFromEditor()});if(revision!==state.revision)return;download(d,'ladderproof-design.json');message('Saved the validated exact design as JSON.');}catch(error){if(revision===state.revision)message(error.message,true);}});
$('export-certificate').addEventListener('click',()=>{if(state.certificate){download(state.certificate,'ladderproof-certificate.json');message('Exported the complete exact certificate. Import it to independently verify all results.');}});
$('open-design').addEventListener('click',()=>$('design-file').click());$('import-certificate').addEventListener('click',()=>$('certificate-file').click());
$('design-file').addEventListener('change',async event=>{const file=event.target.files[0];event.target.value='';if(!file)return;const revision=beginLoading('Reading and validating the design…');try{const raw=await readJSONText(file);if(revision!==state.revision)return;const d=await request('/api/import-design',raw,true);if(revision!==state.revision)return;acceptDesign(d);message('Exact design reopened. Analyze to establish its bound.');}catch(error){loadingFailure(revision,error);}});
$('certificate-file').addEventListener('change',async event=>{const file=event.target.files[0];event.target.value='';if(!file)return;const revision=beginLoading('Reading the certificate. It is not verified yet.');try{const raw=await readJSONText(file);if(revision!==state.revision)return;const certificate=await request('/api/import-certificate',raw,true);if(revision!==state.revision)return;cancelWork('Certificate parsed. Independent verification is required.');run('verify',{certificate},summary=>{if(summary.status!=='verified')throw Error('Independent verification did not complete.');acceptDesign(certificate.design);showCertificate(certificate,true);});}catch(error){loadingFailure(revision,error);}});
$('baseline').addEventListener('click',()=>{if(!state.certificate)return;state.baseline=clone(state.certificate);$('baseline-note').textContent=`Baseline retained: ${state.baseline.design.title}, smallest step ${state.baseline.results.worst_transition.step} V. Change bounds, analyze again, then verify the comparison.`;$('comparison').hidden=true;controls();message('Comparison baseline retained with its exact design and complete certificate.');});
$('compare').addEventListener('click',()=>{if(!state.baseline||!state.certificate)return;run('compare',{before:state.baseline,after:state.certificate},result=>{if(result.status!=='verified-comparison')throw Error('Comparison verification did not complete.');const element=$('comparison');element.hidden=false;element.replaceChildren();for(const text of [`Both certificates independently verified.`, `Baseline minimum: ${result.before.worst_transition.step} V (${result.before.nondecreasing?'nondecreasing':'decrease possible'}).`,`Current minimum: ${result.after.worst_transition.step} V (${result.after.nondecreasing?'nondecreasing':'decrease possible'}).`,`Exact minimum-step change: ${result.minimum_step_change_volts} V.`]){const p=document.createElement('p');p.textContent=text;element.append(p);}message('Comparison complete. Both certificates were independently recomputed.');});});
for(const [id,chart]of [['transfer-tab','transfer'],['steps-tab','steps']])$(id).addEventListener('click',()=>{state.chart=chart;for(const name of ['transfer-tab','steps-tab']){const active=name===id;$(name).classList.toggle('selected',active);$(name).setAttribute('aria-pressed',String(active));}plot();});
// The catalog owns a snapshot. Editing its options invalidates its selection.
const catalogState={request:null,result:null,revision:0};
function catalogClear(text='Catalog changed. Search again to obtain a result.'){
  catalogState.revision++;
  catalogState.result=null;$('catalog-result').hidden=true;$('catalog-status').textContent=text;
  if(state.pending)cancelWork('Inputs changed. The running computation was cancelled.');
}
function catalogRender(focusPart, focusIndex) {
  const parts = catalogState.request.catalog;
  const count = parts.reduce((n, part) => n * part.options.length, 1);
  $('catalog-options-summary').textContent = `Edit tolerances and costs · ${count.toLocaleString()} combinations`;
  const root = $('catalog-parts');
  root.replaceChildren();
  let target;
  parts.forEach((part, partIndex) => {
    const box = document.createElement('div');
    box.className = 'catalog-part';
    const heading = document.createElement('h3');
    heading.textContent = part.id;
    box.append(heading);
    part.options.forEach((option, index) => {
      const row = document.createElement('div');
      row.className = 'catalog-option';
      for (const [key, label] of [['tolerance', 'Tolerance / fraction'], ['cost', 'Cost / units']]) {
        const wrapper = document.createElement('label');
        const caption = document.createElement('span');
        caption.textContent = label;
        if (index > 0) caption.className = 'sr-only';
        const input = document.createElement('input');
        input.value = option[key];
        input.maxLength = 80;
        input.spellcheck = false;
        input.setAttribute('aria-label', `${part.id} option ${index + 1} ${label}`);
        input.addEventListener('input', () => {
          option[key] = input.value.trim();
          catalogClear();
        });
        if (partIndex === focusPart && index === focusIndex && key === 'tolerance') target = input;
        wrapper.append(caption, input);
        row.append(wrapper);
      }
      const remove = document.createElement('button');
      remove.textContent = '×';
      remove.title = `Remove ${part.id} option ${index + 1}`;
      remove.setAttribute('aria-label', remove.title);
      remove.disabled = part.options.length === 1;
      remove.addEventListener('click', () => {
        part.options.splice(index, 1);
        catalogClear();
        catalogRender(partIndex, Math.min(index, part.options.length - 1));
      });
      row.append(remove);
      box.append(row);
    });
    const add = document.createElement('button');
    add.textContent = 'Add option';
    add.setAttribute('aria-label', `Add option for ${part.id}`);
    add.disabled = part.options.length >= 4;
    add.addEventListener('click', () => {
      part.options.push({tolerance: '1/100', cost: '1'});
      catalogClear();
      catalogRender(partIndex, part.options.length - 1);
    });
    box.append(add);
    root.append(box);
  });
  target?.focus();
}
function catalogAccept(value){
  catalogClear('Ready to search.');catalogState.request=clone(value);
  const name='minimum_dnl_lsb' in value?'minimum_dnl_lsb':'minimum_step_volts',design=value.design;
  $('catalog-threshold-label').textContent=name==='minimum_dnl_lsb'?'Minimum DNL / ideal LSB':'Minimum step / V';
  $('catalog-options').open = false;
  $('catalog-target-help').textContent = name === 'minimum_dnl_lsb'
    ? '−1 ideal LSB allows flat steps. Use a DNL threshold above −1 to require an increase.'
    : 'A minimum of 0 V allows flat steps. Use a positive threshold to require an increase.';
  $('catalog-threshold').value=value[name];$('catalog-design-note').textContent=`Snapshot: ${design.title} · ${design.bits} bits · Vref ${design.vref} V. Resistor nominal values are taken from this snapshot.`;$('catalog-editor').hidden=false;catalogRender();controls();
}
function catalogLoad(design, example = false) {
  const loose = example ? '1/10' : '1/20';
  catalogAccept({
    format: 'ladderproof.catalog.v1', design: clone(design), minimum_step_volts: example ? '1/5' : '0',
    catalog: design.resistors.map(r => ({
      id: r.id, options: [{tolerance: loose, cost: '0'}, {tolerance: '1/100', cost: '1'}]
    }))
  });
  $('catalog-design-note').textContent += ` The starting options replace interval bounds with ±${example ? '10' : '5'}% at zero cost or ±1% at one unit per part.`;
  $('catalog-limit').value = '4096';
}
function catalogRequest(){
  const value=clone(catalogState.request);
  value['minimum_dnl_lsb' in value?'minimum_dnl_lsb':'minimum_step_volts']=$('catalog-threshold').value.trim();
  return value;
}
$('catalog-use-design').addEventListener('click',()=>{try{catalogLoad(designFromEditor());}catch(error){message(error.message,true);}});
$('catalog-example').addEventListener('click',async()=>{const revision=beginLoading('Preparing the 2-bit catalog example…'),catalogRevision=catalogState.revision;const ownsResult=()=>{if(revision!==state.revision)return false;if(catalogRevision!==catalogState.revision){state.loading=false;controls();message('Catalog changed. The older example was not applied.');return false;}return true;};try{const d=await request('/api/design',{bits:2,tolerance:'1/10',vref:'1'});if(!ownsResult())return;state.loading=false;controls();catalogLoad(d, true);message('Catalog example ready; current design remains available.');}catch(error){if(ownsResult())loadingFailure(revision,error);}});
$('catalog-open').addEventListener('click',()=>$('catalog-file').click());
$('catalog-file').addEventListener('change',async event=>{
  const file=event.target.files[0];event.target.value='';if(!file||state.pending||state.loading)return;
  const revision=++catalogState.revision,designRevision=state.revision;
  try{
    const raw=await readJSONText(file);
    if(revision!==catalogState.revision||designRevision!==state.revision)return;
    const value=await request('/api/import-catalog',raw,true);
    if(revision!==catalogState.revision||designRevision!==state.revision||state.pending||state.loading)return;
    catalogAccept(value);message('Catalog reopened with its exact design snapshot, options and threshold. Search again to establish a result.');
  }catch(error){if(revision===catalogState.revision&&designRevision===state.revision)message(`${error.message} Current catalog and certificate retained.`,true);}
});
$('catalog-save').addEventListener('click',async()=>{
  if(!catalogState.request||state.pending||state.loading)return;
  const revision=catalogState.revision,designRevision=state.revision;
  try{
    const value=await request('/api/import-catalog',catalogRequest());
    if(revision!==catalogState.revision||designRevision!==state.revision||state.pending||state.loading)return;
    download(value,'ladderproof-catalog.json');message('Saved the exact catalog request. Open it here or replay it with the catalog CLI. Search limits are separate.');
  }catch(error){if(revision===catalogState.revision&&designRevision===state.revision)message(error.message,true);}
});
for(const id of ['catalog-threshold','catalog-limit'])$(id).addEventListener('input',()=>catalogClear());
function showSelection(result, selection) {
  const groups = new Map();
  result.selection.indices.forEach((index, i) => {
    const part = result.request.catalog[i], option = part.options[index];
    const key = option.tolerance + '|' + option.cost;
    if (!groups.has(key)) groups.set(key, {option, parts: []});
    groups.get(key).parts.push(part.id);
  });
  const table = document.createElement('table');
  table.className = 'allocation';
  const caption = document.createElement('caption');
  caption.textContent = 'Selected parts by tolerance and cost';
  const headings = document.createElement('tr');
  for (const name of ['Parts', '± fraction', 'Cost each']) {
    const cell = document.createElement('th');
    cell.scope = 'col';
    cell.textContent = name;
    headings.append(cell);
  }
  table.append(caption, headings);
  for (const {option, parts} of groups.values()) {
    const row = document.createElement('tr');
    for (const value of [parts.join(', '), option.tolerance, option.cost]) {
      const cell = document.createElement('td');
      cell.textContent = value;
      row.append(cell);
    }
    table.append(row);
  }
  const witness = result.selection.certificate.results.worst_transition;
  const step = document.createElement('p');
  step.className = 'catalog-step';
  step.textContent = `Minimum step at ${witness.from} → ${witness.to} · ${witness.step} V (≈ ${display(witness.step)} V)`;
  selection.append(table, step);
}
$('catalog-search').addEventListener('click', () => {
  if (!catalogState.request || state.pending || state.loading) return;
  catalogClear('Searching the finite catalog…');
  const req = catalogRequest(), limit = Number($('catalog-limit').value);
  const focus = beginCatalogFocus($('catalog-search'));
  run('catalog', {request:req, max_designs:limit}, result => {
    catalogState.result = result;
    $('catalog-result').hidden = false;
    const summary = $('catalog-summary'), selection = $('catalog-selection');
    selection.replaceChildren();
    $('catalog-choose').hidden = $('catalog-selection-help').hidden = result.status !== 'optimal';
    const {verified_designs:full, rejected_by_witness:rejected = 0, total_designs:total} = result.work;
    const count = full + rejected;
    const detail = `${full} fully enumerated. ${rejected} rejected by an independently checked step.`;
    if (result.status === 'optimal') {
      summary.textContent = `Optimal in this finite catalog · cost ${result.selection.cost} units · ${count} of ${total} combinations checked. ${detail}`;
      showSelection(result, selection);
      $('catalog-status').textContent = 'Search complete. This is the first feasible choice in exact cost order.';
    } else if (result.status === 'infeasible') {
      summary.textContent = `No listed combination meets the threshold. All ${total} combinations were checked. ${detail}`;
      $('catalog-status').textContent = 'Complete: finite catalog exhausted.';
    } else {
      summary.textContent = `Search unfinished after ${count} checked combinations. ${detail} No optimality or infeasibility conclusion.`;
      $('catalog-status').textContent = `Stopped: ${result.reason || 'work limit'}. Increase the design limit, remove options or try a longer CLI deadline.`;
    }
    message($('catalog-status').textContent);
    finishCatalogFocus(focus, summary);
  });
});
$('catalog-cancel').addEventListener('click',()=>{const focus=beginCatalogFocus($('catalog-cancel'));catalogClear('Search cancelled. No optimality or infeasibility conclusion.');message('Cancelled. Current design and any existing certificate retained.');if(focus&&!focus.moved&&document.hasFocus()&&(document.activeElement===document.body||document.activeElement===focus.origin))$('catalog-search').focus();});
$('catalog-choose').addEventListener('click',()=>{if(!catalogState.result||state.pending||state.loading)return;const selection=clone(catalogState.result);const focus=beginCatalogFocus($('catalog-choose'));$('catalog-status').textContent='Independently verifying the selection…';run('choose',{selection},certificate=>{acceptDesign(certificate.design);showCertificate(certificate,true);$('catalog-status').textContent='Selected certificate independently verified. Export it or retain it as a comparison baseline above.';finishCatalogFocus(focus,$('result-heading'));});});
defaults(6);
