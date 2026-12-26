// Keep the existing inbox and attribute its earlier, unsigned reports to Chris.
async function feedbackEndpoint(req,url,bucket,account){
 const key='feedback/chris/v1.json',update=url.pathname==='/api/feedback/status'
 const error=(message,status=400)=>json({error:message},status)
 const reading=req.method==='GET'&&!update
 if(!reading&&req.method!=='POST')return error('Method not allowed.',405)
 const allowed=(reading||update)?account==='triage':['chris','zach'].includes(account)
 if(!allowed)return error('Unavailable for this account.',403)

 let input
 if(!reading){
  const maxBytes=24*1024
  if(Number(req.headers.get('content-length'))>maxBytes)return error('Feedback is too long.',413)
  try{
   const reader=req.body.getReader(),decoder=new TextDecoder()
   let size=0,text=''
   for(;;){
    const {done,value}=await reader.read()
    if(done)break
    size+=value.byteLength
    if(size>maxBytes){await reader.cancel();return error('Feedback is too long.',413)}
    text+=decoder.decode(value,{stream:true})
   }
   input=JSON.parse(text+decoder.decode())
  }catch{return error('Invalid feedback request.')}
  if(typeof input?.id!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(input.id))return error('Invalid feedback ID.')
  if(update){
   if(Object.keys(input).length!==2||!['new','reviewing','resolved'].includes(input.status))return error('Choose a valid feedback status.')
  }else{
   const {type,message,page,route}=input
   if(Object.keys(input).length!==5||!['bug','suggestion'].includes(type))return error('Choose a bug report or suggestion.')
   if(typeof message!=='string'||!message.trim()||message.length>3000)return error('Enter a message of up to 3,000 characters.')
   if(typeof page!=='string'||!page.trim()||page.length>120||/[\u0000-\u001f]/.test(page))return error('Invalid page name.')
   if(typeof route!=='string'||route.length>200||!/^(?:[a-z0-9_-]+(?:\/[a-zA-Z0-9_.:%-]+)*)?$/.test(route)||route.includes('..'))return error('Invalid page link.')
   input.message=message.trim()
   input.page=page.trim()
   input.author=account
  }
 }
 // A conditional write preserves reports submitted while SysAdmin reviews another.
 for(let attempt=0;attempt<4;attempt++){
  const row=await bucket.get(key)
  const items=row?await row.json():[]
  if(!Array.isArray(items))return error('Feedback is temporarily unavailable.',503)
  for(const item of items)item.author??='chris'
  if(reading){
   const newCount=items.filter(item=>item.status==='new').length
   return json(url.searchParams.get('summary')==='1'?{newCount}:{items,newCount})
  }
  const now=new Date().toISOString()
  const {id}=input,found=items.find(item=>item.id===id)
  let result
  if(update){
   if(!found)return error('Feedback not found.',404)
   if(found.status===input.status)return json({ok:true,item:found})
   found.status=input.status
   found.updatedAt=now
   result={ok:true,item:found}
  }else{
   result={ok:true,id}
   if(found){
    // Replaying a submission cannot reset a reviewed report or expose its status.
    if(Object.keys(input).some(k=>input[k]!==found[k]))return error('This submission ID is already in use.',409)
    return json(result)
   }
   items.unshift({...input,status:'new',createdAt:now,updatedAt:now})
  }
  const data=JSON.stringify(items)
  // Leave room for later status changes and never evict past reports.
  if(!update&&new TextEncoder().encode(data).length>4*1024*1024)return error('The feedback inbox is full. Please contact SysAdmin.',507)
  const onlyIf=row?{etagMatches:row.etag}:{etagDoesNotMatch:'*'}
  if(await bucket.put(key,data,{onlyIf}))return json(result)
 }
 return error('The inbox changed. Please try again.',409)
}
