.intel_syntax noprefix
mov rax,[r9+24]
cmp rax,1
jbe fail
cmp rax,[rsp+24]
ja fail
dec rax
imul rax,rax,56
add rax,[rsp+16]
cmp DWORD PTR [rax+32],0
je flags_ok
cmp DWORD PTR [rax+32],2
jne fail
# A constructor that gives its object unless it returns one: bit 1 of the
# last descriptor word, never set for a derived one.
mov r10d,[rax+20]
cmp r10,[r9+272]
jae fail
mov r11,[r9+264]
lea r11,[r11+r10*8]
test BYTE PTR [r9+r11*8+56],2
jz fail
mov r10,rsi
shr r10,48
cmp r10d,0xfffb
je flags_ok
mov rsi,[rdi+16]
flags_ok:
# The caller continues natively only in the realm we are in: control word
# 15 and everything its code embeds belong to that realm.
mov r10d,[rax+36-56]
cmp r10,[r9+120]
jne fail
mov r10d,[rax+8]
cmp r10,[r9+48]
jne fail
mov r10d,[rax+12-56]
cmp r10,[r9]
jae fail
add r10,[r9+280]
mov r11,[r9+r10*8]
test r11,r11
jz fail
mov r10d,[rax+16]
cmp r10,[r9+40]
ja fail
cmp r10d,[rax+24]
jbe fail
mov [r9+32],r10
cmp DWORD PTR [rax],-1
je no_window
mov r10d,[rax]
mov [r9+32],r10
mov r10d,[rax+16]
no_window:
shl r10,3
sub rdi,r10
mov r10d,[rax+24]
mov [rdi+r10*8],rsi
mov r10d,[rax+16-56]
lea rdi,[rdi+r10*8]
dec QWORD PTR [r9+24]
inc QWORD PTR [r9+80]
jmp r11
fail:
mov eax,[r9+104]
shl rax,32
or rax,r8
ret
