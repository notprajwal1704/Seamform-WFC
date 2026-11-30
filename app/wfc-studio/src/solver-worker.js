import {WFCSolver} from './solver.js';
let engine=null;
self.onmessage=event=>{
  const {type,config,seed,count,request,candidates}=event.data;
  try{
    if(type==='batch'){
      for(let i=0;i<count;i++){
        self.postMessage({type:'progress',request,index:i,count,seed:seed+i});
        const candidate=candidates?.[i];
        const result=new WFCSolver(candidate?.config||config,candidate?.seed??seed+i).solve();
        self.postMessage({type:'outcome',request,index:i,result});
      }
      self.postMessage({type:'done',request});
    }else if(type==='prepare'){
      engine=new WFCSolver(config,seed);self.postMessage({type:'step',request,result:engine.snapshot()});
    }else if(type==='step'){
      if(!engine)throw new Error('Start a new step simulation first.');
      engine.deadline=performance.now()+3000;engine.advance();self.postMessage({type:'step',request,result:engine.snapshot()});
    }
  }catch(error){self.postMessage({type:'error',request,message:error.message});}
};
