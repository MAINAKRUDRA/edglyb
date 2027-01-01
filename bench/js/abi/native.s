.intel_syntax noprefix
# call stub: rax=callee, rsi=this, r10d=param:argc:dst:window, r11d=next
#
# The next Frame and the registers from the top of the stack mean nothing until
# the depth moves, so each word goes there as soon as it is known, before the
# last guard. That leaves registers free: only three are saved. Nothing else is
# written before `commit`, apart from the caller's pc, which an exit writes too.
#
# rbx = callee's cell, then the arguments to copy; rbp = next Frame;
# r12 = descriptor; r11 = registers of the callee; rax = its code.

# What the callee sees as `this` goes on at \to.
.macro THIS to
	cmp DWORD PTR [r12+20],1
	je \to
	cmp DWORD PTR [r12+20],0
	je fail
	cmp DWORD PTR [r12+20],3
	je 2f
	cmp DWORD PTR [r12+20],4
	ja fail # a class, which only NEW may call
	jne 1f
	# An arrow function of a module: its own `this`, when it has one, is a variable.
	movabs rsi,0xfffa000000000000
	jmp \to
1:	# Sloppy: objects stay, undefined and null become the global, others leave.
	mov r11,rsi
	shr r11,48
	cmp r11d,0xfffb
	je \to
	cmp r11d,0xfffa
	jne fail
	mov r11,rsi
	shl r11,16
	shr r11,17
	jnz fail
2:	mov rsi,[r9+56]
	jmp \to
.endm

# From the receiver to the jump. special=0 is an ordinary call; the other copy
# asks for the mode where tail calls and NEW differ.
.macro BODY special
	mov r11d,[r9+32]
	mov [rbp+16],r11d
	sub r11d,[rbp-40]
	lea r11,[rdi+r11*8]
	mov [r11+24],rax
	mov [r11+16],rsi
	mov rsi,[rdx+rbx*8+24]
	mov [r11+8],rsi
	mov ebx,r10d
	shr ebx,16
	movzx ebx,bl
	mov [rbp+28],ebx
	cmp ebx,[r12+12]
	cmova ebx,[r12+12]
	mov eax,[r12]
	add rax,rbx
	cmp rax,[r9]
	jae fail
	mov [rbp+12],eax
	add rax,[r9+280]
	mov rax,[r9+rax*8]
	test rax,rax
	jz fail
.if \special
	cmp DWORD PTR [r9+64],1
	jne commit\special
	# A built-in with text keeps its caller's frame, like the native it stands for.
	cmp DWORD PTR [r12+8],-1
	je 1f
	mov DWORD PTR [r9+64],0
	jmp commit\special
1:	# Require a normal frame without handlers and no tail window already.
	cmp DWORD PTR [rbp-56],-1
	jne fail
	cmp DWORD PTR [rbp-24],0
	jne fail
	mov esi,[r9+48]
	cmp DWORD PTR [rbp-48],esi
	jne fail
.endif
commit\special:
	# Next Frame, trusted metadata and stack space have been checked.
	mov DWORD PTR [rbp],-1
	# Count successful transfers (four control words per published function).
	mov esi,[rbp+20]
	shl rsi,5
	inc QWORD PTR [r9+rsi+360]
	mov esi,[r9+48]
	mov [rbp+8],esi
	mov esi,[r12+8]
	mov [rbp+52],esi
	mov DWORD PTR [rbp+32],0
	mov DWORD PTR [rbp+48],0
	mov esi,[r12+4]
	add [r9+32],rsi
	movabs rsi,0xfffa000000000000
	mov [rbp+40],rsi
	mov [r11],rsi
	mov [r11+32],rsi
.if \special
	cmp DWORD PTR [r9+64],2
	jne initialized
	# All guards complete. Allocate as new_cell does. The header says how many
	# words: an even number, at least six.
	push rax
	push rcx
	movq xmm0,rsi
	punpcklqdq xmm0,xmm0
	movzx ecx,WORD PTR [r12+54]
	mov rax,[r9+144]
	add [r9+144],rcx
	movups [rdx+rax*8+16],xmm0
	movups [rdx+rax*8+32],xmm0
	cmp ecx,6
	je filled
	lea rsi,[rdx+rax*8]
more:
	movups [rsi+rcx*8-16],xmm0
	sub ecx,2
	cmp ecx,6
	ja more
filled:
	pop rcx
	mov QWORD PTR [rdx+rax*8+8],0
	mov rsi,[r12+48]
	mov [rdx+rax*8],rsi
	movabs rsi,0xfffb000000000000
	or rax,rsi
	mov [r11+16],rax
	mov rsi,[r11+24]
	mov [r11+32],rsi
	mov [rbp+40],rsi
	mov DWORD PTR [rbp+32],2
	mov esi,[r9+120]
	mov [rbp+48],esi
	pop rax
initialized:
.endif
	mov esi,r10d
	shr esi,8
	movzx esi,sil
	add esi,[rbp-40]
	mov [rbp+24],esi
	cmp r10d,0x1000000
	jae parameter\special
	movzx r10d,r10b
window\special:
	mov esi,[rbp-40]
	lea esi,[rsi+r10+2]
	mov [rbp+4],esi
	lea r10,[rdi+r10*8]
	test ebx,ebx
	jz 4f
3:	mov rsi,[r10+rbx*8+8]
	mov [r11+rbx*8+32],rsi
	dec ebx
	jnz 3b
4:
.if \special
	cmp DWORD PTR [r9+64],1
	je slide
.endif
	mov rdi,r11
	inc QWORD PTR [r9+24]
	inc QWORD PTR [r9+72]
	dec r8d
	pop r12
	pop rbp
	pop rbx
	jmp rax
parameter\special:
	# INVOKE parameter index plus one, or 255 for zero args
	mov esi,r10d
	shr esi,24
	movzx r10d,r10b
	cmp DWORD PTR [rbp+28],0
	je 5f
	mov rsi,[rdi+rsi*8-8]
	mov [rdi+r10*8+16],rsi
5:	mov rsi,[r11+24]
	mov [rdi+r10*8],rsi
	mov rsi,[r11+16]
	mov [rdi+r10*8+8],rsi
	jmp window\special
.endm

	cmp r8d,1
	jbe refuse
	push rbx
	push rbp
	push r12
	mov rbp,[r9+24]
	cmp rbp,[rsp+48]
	jae fail
	mov rbx,rax
	shr rbx,48
	cmp ebx,0xfffb
	jne fail
	imul rbp,rbp,56
	add rbp,[rsp+40]
	mov [rbp-44],r11d
	mov ebx,eax
	lea r12,[rbx+3]
	cmp r12,rcx
	jae fail
	cmp BYTE PTR [rdx+rbx*8+4],18
	jne fail
	mov r12d,[rdx+rbx*8+16]
	# Descriptors and targets are regions of the control slice.
	cmp r12,[r9+272]
	jae fail
	mov [rbp+20],r12d
	mov r11,[r9+264]
	lea r12,[r11+r12*8]
	lea r12,[r9+r12*8]
	mov r11d,[r9+120]
	cmp [r12+16],r11d
	jne fail
	mov [rbp+36],r11d
	mov r11d,[r12+4]
	add r11,[r9+32]
	cmp r11,[r9+40]
	ja fail
	cmp DWORD PTR [r9+64],0
	jne special
	cmp DWORD PTR [r12+20],1
	jne other
ordinary:
	BODY 0
other:
	THIS ordinary

special:
	cmp DWORD PTR [r9+64],2
	je construct
	THIS received
construct:
	cmp QWORD PTR [r12+24],0
	je fail
	cmp DWORD PTR [r12+20],5
	jne 1f
	# NEW of a class without fields. The prototype in its cell is its own and
	# stays, so it also says which evaluation of the class this is.
	mov r11,[rdx+rbx*8+32]
	cmp r11,[r12+40]
	jne fail
	jmp room
1:	# An ordinary constructor with a guarded own data prototype.
	# Reload the spill pointer (it can move independently of the shape).
	mov r11d,[rdx+rbx*8]
	cmp r11,[r12+24]
	jne fail
	mov r11d,[rdx+rbx*8+12]
	add r11,[r12+32]
	cmp r11,rcx
	jae fail
	mov r11,[rdx+r11*8]
	cmp r11,[r12+40]
	jne fail
room:
	movzx r11d,WORD PTR [r12+54]
	add r11,[r9+144]
	cmp r11,[r9+152]
	ja fail
	cmp r11,rcx
	ja fail
received:
	BODY 1
slide:
	# Move arguments and the initialized prefix down into our own frame.
	# Destinations are below sources. No borrowed caller args overwritten.
	push rax
	mov ebx,[rbp+28]
	add ebx,2
	xor eax,eax
6:	mov rsi,[r10+rax*8]
	mov [rdi+rax*8],rsi
	inc eax
	cmp eax,ebx
	jb 6b
	mov eax,[rbp-40]
	mov [rbp-56],eax
	lea esi,[rax+2]
	mov [rbp-52],esi
	add eax,ebx
	mov [rbp-40],eax
	add eax,[r12+4]
	mov DWORD PTR [r9+32],eax
	mov eax,[rbp+12]
	mov [rbp-44],eax
	mov eax,[rbp+20]
	mov [rbp-36],eax
	mov eax,[rbp+52]
	mov [rbp-4],eax
	mov eax,[rbp+28]
	mov [rbp-28],eax
	lea rdi,[rdi+rbx*8]
	mov ebx,[r12+12]
	cmp eax,ebx
	cmovb ebx,eax
	add ebx,5
	xor eax,eax
7:	mov rsi,[r11+rax*8]
	mov [rdi+rax*8],rsi
	inc eax
	cmp eax,ebx
	jb 7b
	inc QWORD PTR [r9+72]
	dec r8d
	pop rax
	pop r12
	pop rbp
	pop rbx
	jmp rax
fail:
	pop r12
	pop rbp
	pop rbx
refuse:
	mov eax,[r9+104]
	shl rax,32
	or rax,r8
	or rax,0x1000000
	ret
