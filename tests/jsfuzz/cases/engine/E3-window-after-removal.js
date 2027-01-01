let f=document.body.appendChild(document.createElement('iframe')),w=f.contentWindow;f.srcdoc='<script>z=1</script>';new Promise(r=>f.onload=()=>{f.remove();r(typeof w.z)})
