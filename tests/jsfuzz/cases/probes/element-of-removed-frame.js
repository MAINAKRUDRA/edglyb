//host only
(()=>{const f=document.createElement("iframe");document.body.append(f);const w=f.contentWindow;w.q=1;f.remove();let a;try{a=w.document.createElement("b").tagName}catch(e){a=e.name}const b=a==="B"?w.document.createElement("b"):null;let ran="-";if(b){b.onclick=()=>{ran="ran"};b.click()}return [0,[typeof w.q,typeof w.document,a,ran],[]]})()
