"use strict";
async function pullContacts(provider, credentials, request) {
  const contacts=[];let after,complete=false;
  for(let page=0;page<10;page++){
    let data,rows;
    if(provider==="attio") {data=await request("https://api.attio.com/v2/objects/people/records/query",credentials.token,"POST",{limit:100,offset:page*100});rows=data.data;}
    else if(provider==="hubspot") {data=await request("https://api.hubapi.com/crm/v3/objects/contacts?limit=100&properties=email,firstname,lastname"+(after?"&after="+encodeURIComponent(after):""),credentials.token);rows=data.results;}
    else if(provider==="ghl") {data=await request("https://services.leadconnectorhq.com/contacts/search",credentials.token,"POST",{locationId:credentials.locationId,page:page+1,pageLimit:100},{Version:"2021-07-28"});rows=data.contacts;}
    else throw Error("Unsupported CRM.");
    if(!Array.isArray(rows))throw Error("CRM returned an unexpected response.");
    for(const r of rows){
      const id=provider==="attio"?r.id?.record_id:r.id;
      if(typeof id!=="string")continue;
      const name=provider==="attio"?r.values?.name?.[0]:provider==="hubspot"?r.properties:r;
      contacts.push({provider,id,firstName:String(name?.first_name || name?.firstname || name?.firstName || "").slice(0,150),lastName:String(name?.last_name || name?.lastname || name?.lastName || "").slice(0,150),email:String(provider==="attio"?r.values?.email_addresses?.[0]?.email_address || "":provider==="hubspot"?r.properties?.email || "":r.email || "").slice(0,320)});
    }
    after=data.paging?.next?.after;
    if(provider==="hubspot" ? !after : rows.length<100){complete=true;break;}
  }
  return {contacts,complete,limit:1000};
}
module.exports={pullContacts};
