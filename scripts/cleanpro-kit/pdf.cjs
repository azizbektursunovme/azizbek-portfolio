// eslint-disable-next-line @typescript-eslint/no-require-imports
const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1600,height:900}});await p.goto('file://'+__dirname+'/guide.html');await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(600);
const over=await p.evaluate(()=>[...document.querySelectorAll('section')].map((s,i)=>s.scrollHeight>901||s.scrollWidth>1601?i+1+':'+s.scrollWidth+'x'+s.scrollHeight:0).filter(Boolean));console.log('over',over.join(' '));
await p.pdf({path:__dirname+'/guide.pdf',width:'1600px',height:'900px',printBackground:true});await b.close()})()
