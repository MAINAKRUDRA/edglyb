.intel_syntax noprefix
# call stub: rax=callee, rsi=this, r10d=param:argc:dst:window, r11d=next
cmp r8d,1
jbe refuse
push rbx
mov rbx,rax
shr rbx,48
cmp ebx,0xfffb
jne unsaved
mov ebx,eax
add rbx,3
cmp rbx,rcx
jae unsaved
cmp BYTE PTR [rdx+rbx*8-20],18
je script
cmp BYTE PTR [rdx+rbx*8-20],19
jne unsaved
cmp DWORD PTR [r9+64],2
je unsaved
# A built-in. Hand over what is known: callee and receiver in the two words
# that only the launcher reads, window:dst:argc:param and the next position in
# upper halves. Exit 5: the driver makes this call and nothing else.
mov [r9+96],rax
mov [r9+88],rsi
mov [r9+68],r10d
mov [r9+108],r11d
pop rbx
mov eax,[r9+104]
shl rax,32
or rax,r8
or rax,0x5000000
jmp out
script:
sub rbx,3
push rbp
push r12
push r13
push r14
push r15
mov rbp,[r9+24]
cmp rbp,[rsp+72]
jae fail
mov r13d,[rdx+rbx*8+16]
# Descriptors and targets are regions of the control slice.
cmp r13,[r9+272]
jae fail
mov r14,[r9+264]
lea r14,[r14+r13*8]
lea r14,[r9+r14*8]
cmp DWORD PTR [r14+20],0
je fail
mov r15d,[r9+120]
cmp [r14+16],r15d
jne fail
mov r15d,[r14+4]
add r15,[r9+32]
cmp r15,[r9+40]
ja fail
cmp DWORD PTR [r9+64],2
jne plain
# NEW: an ordinary constructor with a guarded own data prototype.
# Reload the spill pointer (it can move independently of the shape).
cmp QWORD PTR [r14+24],0
je fail
mov r15d,[rdx+rbx*8]
cmp r15,[r14+24]
jne fail
mov r15d,[rdx+rbx*8+12]
add r15,[r14+32]
cmp r15,rcx
jae fail
mov r15,[rdx+r15*8]
cmp r15,[r14+40]
jne fail
mov r15,[r9+144]
add r15,6
cmp r15,[r9+152]
ja fail
cmp r15,rcx
ja fail
jmp receiver
plain:
cmp DWORD PTR [r14+20],1
je receiver
cmp DWORD PTR [r14+20],3
je global
cmp DWORD PTR [r14+20],4
jne sloppy
# An arrow function of a module: its own `this`, when it has one, is a variable.
movabs rsi,0xfffa000000000000
jmp receiver
sloppy:
mov r15,rsi
shr r15,48
cmp r15d,0xfffb
je receiver
mov r15,rsi
or r15,1
movabs r12,0xfffa000000000001
cmp r15,r12
jne fail
global:
mov rsi,[r9+56]
receiver:
mov r15d,r10d
shr r15d,16
and r15d,255
cmp r15d,[r14+12]
cmova r15d,[r14+12]
mov r12d,[r14]
add r12,r15
cmp r12,[r9]
jae fail
mov rbp,[r9+280]
add rbp,r12
mov rbp,[r9+rbp*8]
test rbp,rbp
jz fail
cmp DWORD PTR [r9+64],1
jne normal
# A built-in with text keeps its caller's frame, like the native it stands for.
cmp DWORD PTR [r14+8],-1
jne tail
mov DWORD PTR [r9+64],0
jmp normal
tail:
# Require a normal frame without handlers and no tail window already.
push rbp
mov rbp,[r9+24]
imul rbp,rbp,56
add rbp,[rsp+72]
cmp DWORD PTR [rbp-56],-1
jne badtail
cmp DWORD PTR [rbp-24],0
jne badtail
mov r12d,[r9+48]
cmp DWORD PTR [rbp-48],r12d
jne badtail
pop rbp
mov r12d,[r14]
add r12,r15
jmp normal
badtail:
pop rbp
jmp fail
normal:
# commit: next Frame, trusted metadata and stack space have been checked
push rbp
mov rbp,[r9+24]
imul rbp,rbp,56
add rbp,[rsp+72]
mov [rbp-44],r11d
mov DWORD PTR [rbp],-1
mov [rbp+12],r12d
mov [rbp+20],r13d
# Count successful transfers (four control words per published function).
mov r12,r13
shl r12,2
inc QWORD PTR [r9+r12*8+360]
mov r12d,[r9+48]
mov [rbp+8],r12d
mov r12d,[r9+120]
mov [rbp+36],r12d
mov r12d,[r14+8]
mov [rbp+52],r12d
mov DWORD PTR [rbp+32],0
mov DWORD PTR [rbp+48],0
movabs r12,0xfffa000000000000
mov [rbp+40],r12
mov r11d,[r9+32]
mov [rbp+16],r11d
mov r13d,[r14+4]
add [r9+32],r13
sub r11d,[rbp-40]
lea r11,[rdi+r11*8]
mov [r11],r12
mov [r11+32],r12
cmp DWORD PTR [r9+64],2
jne initialized
# All guards complete. Allocate as new_cell for a six-word object.
mov rsi,[r9+144]
add QWORD PTR [r9+144],6
mov r13,[r14+48]
mov [rdx+rsi*8],r13
mov QWORD PTR [rdx+rsi*8+8],0
mov [rdx+rsi*8+16],r12
mov [rdx+rsi*8+24],r12
mov [rdx+rsi*8+32],r12
mov [rdx+rsi*8+40],r12
movabs r13,0xfffb000000000000
or rsi,r13
mov [r11+32],rax
mov [rbp+40],rax
mov DWORD PTR [rbp+32],2
mov r13d,[r9+120]
mov [rbp+48],r13d
initialized:
mov [r11+24],rax
mov [r11+16],rsi
mov r13,[rdx+rbx*8+24]
mov [r11+8],r13
movzx ebx,r10b
lea r13,[rdi+rbx*8]
add ebx,[rbp-40]
add ebx,2
mov [rbp+4],ebx
shr r10d,8
movzx ebx,r10b
add ebx,[rbp-40]
mov [rbp+24],ebx
shr r10d,8
movzx ebx,r10b
mov [rbp+28],ebx
shr r10d,8
test r10d,r10d
jz copy
# INVOKE parameter index plus one, or 255 for zero args
test ebx,ebx
jz method
mov r12,[rdi+r10*8-8]
mov [r13+16],r12
method:
mov [r13],rax
mov [r13+8],rsi
copy:
test r15d,r15d
jz enter
again:
dec r15d
mov r12,[r13+r15*8+16]
mov [r11+r15*8+40],r12
jnz again
enter:
cmp DWORD PTR [r9+64],1
jne pushed
# Move arguments and the initialized prefix down into our own frame.
# Destinations are below sources. No borrowed caller args overwritten.
mov r12d,[rbp+28]
add r12,2
xor eax,eax
slide:
mov rbx,[r13+rax*8]
mov [rdi+rax*8],rbx
inc rax
cmp rax,r12
jb slide
mov eax,[rbp-40]
mov [rbp-56],eax
lea ebx,[rax+2]
mov [rbp-52],ebx
add eax,r12d
mov [rbp-40],eax
add eax,[r14+4]
mov DWORD PTR [r9+32],eax
mov rax,[rbp+12]
mov r15d,[rbp+20]
mov [rbp-36],r15d
mov [rbp-44],eax
mov eax,[rbp+52]
mov [rbp-4],eax
mov eax,[rbp+28]
mov [rbp-28],eax
lea rdi,[rdi+r12*8]
mov r12d,[r14+12]
cmp eax,r12d
cmovb r12d,eax
add r12,5
xor eax,eax
slide_regs:
mov rbx,[r11+rax*8]
mov [rdi+rax*8],rbx
inc rax
cmp rax,r12
jb slide_regs
jmp ready
pushed:
mov rdi,r11
inc QWORD PTR [r9+24]
ready:
inc QWORD PTR [r9+72]
dec r8d
pop rax
pop r15
pop r14
pop r13
pop r12
pop rbp
pop rbx
jmp rax
fail:
pop r15
pop r14
pop r13
pop r12
pop rbp
unsaved:
pop rbx
refuse:
mov eax,[r9+104]
shl rax,32
or rax,r8
or rax,0x1000000
out:
ret
