for(let i=0;i<600;i++)new Function("return "+i)();function cb(x){}function run(){[1].findIndex.apply([1],[cb])}for(let i=0;i<200;i++)run();"ok"
