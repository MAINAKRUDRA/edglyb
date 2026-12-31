// step ADDRESS SKIP COUNT program args... : run a PIE to the SKIPth arrival at ADDRESS (as in its symbol table), then print COUNT instruction addresses. x86-64 Linux; used by trace.py.
#include <stdio.h>
#include <stdlib.h>
#include <sys/ptrace.h>
#include <sys/personality.h>
#include <sys/wait.h>
#include <sys/user.h>
#include <unistd.h>
#include <stddef.h>
int main(int c,char**v){long at=strtol(v[1],0,16)+0x555555554000,skip=atol(v[2]),n=atol(v[3]);pid_t p=fork();
 if(!p){personality(ADDR_NO_RANDOMIZE);ptrace(PTRACE_TRACEME,0,0,0);freopen("/dev/null","w",stdout);execv(v[4],v+4);_exit(1);}
 int s;waitpid(p,&s,0);
 ptrace(PTRACE_POKEUSER,p,offsetof(struct user,u_debugreg[0]),at);ptrace(PTRACE_POKEUSER,p,offsetof(struct user,u_debugreg[7]),1);
 struct user_regs_struct r;
 while(skip-->0){ptrace(PTRACE_CONT,p,0,0);waitpid(p,&s,0);if(WIFEXITED(s)){fprintf(stderr,"exited\n");return 1;}}
 ptrace(PTRACE_POKEUSER,p,offsetof(struct user,u_debugreg[7]),0);
 for(long i=0;i<n;i++){ptrace(PTRACE_GETREGS,p,0,&r);printf("%llx\n",r.rip-0x555555554000);ptrace(PTRACE_SINGLESTEP,p,0,0);waitpid(p,&s,0);if(WIFEXITED(s))break;}
 kill(p,9);return 0;}
