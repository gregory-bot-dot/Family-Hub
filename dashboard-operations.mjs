// Pure operations; not exposed as HTTP routes until authentication and storage are configured.
const modules = new Set(["tasks","events","shopping"]);
const text = (v,max=200) => { if(typeof v!=="string" || !v.trim() || v.length>max) throw Error("Invalid text"); return v.trim(); };
const date = v => { if(typeof v!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(v) || !Number.isFinite(Date.parse(v)) || new Date(v).toISOString().slice(0,10)!==v) throw Error("Invalid date"); return v; };
const time = v => { if(typeof v!=="string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw Error("Invalid time"); return v; };
export function applyDashboardOperation(data, operation, permissions, now=Date.now()) {
  const {module, action, id, fields={}}=operation;
  if(!modules.has(module) || permissions?.[module]?.[action]!==true) throw Error("Forbidden");
  if(typeof id!=="string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(id)) throw Error("Invalid id");
  if(!["add","complete"].includes(action)) throw Error("Unsupported action");
  const items=data[module] == null ? [] : data[module];
  if(!Array.isArray(items)) throw Error("Invalid collection");
  const existing=items.find(item=>item && item.id===id);
  if(action==="complete"){
    if(module==="events" || !existing || typeof fields.done!=="boolean") throw Error("Invalid completion");
    return {...data,[module]:items.map(item=>item && item.id===id?{...item,done:fields.done}:item)};
  }
  const title=text(fields.title);
  let item={id,title};
  if(module==="tasks") item={...item,person:"",date:fields.date?date(fields.date):"",priority:"normal",done:false,createdAt:now};
  if(module==="shopping") item={...item,done:false};
  if(module==="events"){
    const allDay=fields.allDay===true;
    const startTime=allDay?"":time(fields.startTime);
    const endTime=allDay||!fields.endTime?"":time(fields.endTime);
    if(endTime && endTime<=startTime) throw Error("Invalid time range");
    item={...item,date:date(fields.date),person:"",allDay,startTime,endTime,location:"",notes:"",recurrence:"none",recurrenceEnd:""};
  }
  if(existing){
    const same=Object.keys(item).filter(k=>k!=="createdAt").every(k=>existing[k]===item[k]);
    if(!same) throw Error("Id conflict");
    return data;
  }
  return {...data,[module]:[...items,item]};
}
