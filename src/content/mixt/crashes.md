---
title: "😐"
slug: crashes
description: "实际上没有任何意义的crashes，因为是第一次就传上来了(?"
date: 2026-11-25
author: mixt
category: 无
tags: [Linux kernel]
featured: false
draft: true
---
# 利用syzkaller挖到的那些无意义crashes

![image-20261124205455750](C:\Users\10935\AppData\Roaming\Typora\typora-user-images\image-20261124205455750.png)

这是用`syzkaller`全随机扫出来的漏洞

里面有一个`slab-out-of-bounds`并生成了C语言报告

> 触发这个需要`root`权限。。。

这是`syzkaller`生成的触发报告

```c
#define _GNU_SOURCE

#include <endian.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mount.h>
#include <sys/syscall.h>
#include <sys/types.h>
#include <unistd.h>

uint64_t r[1] = {0xffffffffffffffff};

int main(void)
{
  syscall(__NR_mmap, /*addr=*/0x1ffffffff000ul, /*len=*/0x1000, /*prot=*/0ul,
          /*flags=MAP_FIXED|MAP_ANONYMOUS|MAP_PRIVATE*/ 0x32ul,
          /*fd=*/(intptr_t)-1, /*offset=*/0ul);
  syscall(__NR_mmap, /*addr=*/0x200000000000ul, /*len=*/0x1000000,
          /*prot=PROT_WRITE|PROT_READ|PROT_EXEC*/ 7ul,
          /*flags=MAP_FIXED|MAP_ANONYMOUS|MAP_PRIVATE*/ 0x32ul,
          /*fd=*/(intptr_t)-1, /*offset=*/0ul);
  syscall(__NR_mmap, /*addr=*/0x200001000000ul, /*len=*/0x1000, /*prot=*/0ul,
          /*flags=MAP_FIXED|MAP_ANONYMOUS|MAP_PRIVATE*/ 0x32ul,
          /*fd=*/(intptr_t)-1, /*offset=*/0ul);
  const char* reason;
  (void)reason;
  intptr_t res = 0;
  if (write(1, "executing program\n", sizeof("executing program\n") - 1)) {
  }
  //  openat$dm_control arguments: [
  //    fd: const = 0xffffffffffffff9c (8 bytes)
  //    file: ptr[in, buffer] {
  //      buffer: {2f 64 65 76 2f 6d 61 70 70 65 72 2f 63 6f 6e 74 72 6f 6c 00}
  //      (length 0x14)
  //    }
  //    flags: open_flags = 0x2 (4 bytes)
  //    mode: const = 0x0 (2 bytes)
  //  ]
  //  returns fd_dm_ctl
  memcpy((void*)0x200000000140, "/dev/mapper/control\000", 20);
  res = syscall(__NR_openat, /*fd=*/0xffffffffffffff9cul,
                /*file=*/0x200000000140ul, /*flags=O_RDWR*/ 2, /*mode=*/0);
  if (res != -1)
    r[0] = res;
  //  ioctl$DM_LIST_DEVICES arguments: [
  //    fd: fd_dm_ctl (resource)
  //    cmd: const = 0xc138fd02 (4 bytes)
  //    arg: ptr[inout, dm_ioctl_t[dm_id_empty, array[int8], const[0, int32],
  //    const[0, int32]]] {
  //      dm_ioctl_t[dm_id_empty, array[int8], const[0, int32], const[0, int32]]
  //      {
  //        version_major: const = 0x4 (4 bytes)
  //        version_minor: const = 0x0 (4 bytes)
  //        version_patch: const = 0x0 (4 bytes)
  //        data_size: bytesize = 0x138 (4 bytes)
  //        data_start: offsetof = 0x138 (4 bytes)
  //        target_count: const = 0x0 (4 bytes)
  //        open_count: const = 0x0 (4 bytes)
  //        flags: dm_ioctl_flags = 0x0 (4 bytes)
  //        event_nr: const = 0x0 (4 bytes)
  //        padding: const = 0x0 (4 bytes)
  //        id: dm_id_empty {
  //          dev: const = 0x0 (8 bytes)
  //          pad = 0x0 (264 bytes)
  //        }
  //        data: buffer: {} (length 0x0)
  //      }
  //    }
  //  ]
  *(uint32_t*)0x200000000180 = 4;
  *(uint32_t*)0x200000000184 = 0;
  *(uint32_t*)0x200000000188 = 0;
  *(uint32_t*)0x20000000018c = 0x138;
  *(uint32_t*)0x200000000190 = 0x138;
  *(uint32_t*)0x200000000194 = 0;
  *(uint32_t*)0x200000000198 = 0;
  *(uint32_t*)0x20000000019c = 0;
  *(uint32_t*)0x2000000001a0 = 0;
  *(uint32_t*)0x2000000001a4 = 0;
  *(uint64_t*)0x2000000001a8 = 0;
  syscall(__NR_ioctl, /*fd=*/r[0], /*cmd=*/0xc138fd02,
          /*arg=*/0x200000000180ul);
  return 0;
}
```

可以看到触发漏洞需要打开`/dev/mapper/control`

但`/dev/mapper/control`是。。。

```shell
text@syzkaller:/$ ls -l /dev/mapper/control
crw-------. 1 root root 10, 236 Nov 24 12:46 /dev/mapper/control
```

## 一.报告分析

```shell
root@syzkaller:/# ./usr/exp
executing progra[   31.930447] audit: type=1400 audit(1795524391.480:5): avc:  denied  { execmem } for  pid=314 comm="exp" scontext=system_u:system_r:kernel_t:s0 tcontext=system_u:system_r:kernel_t:s0 tclass=process permissive=1
m
[   31.936405] ==================================================================
[   31.938635] BUG: KASAN: slab-out-of-bounds in list_devices+0x4cd/0x4e0
[   31.940638] Write of size 8 at addr ffff888008aafd38 by task exp/314
[   31.942680]
[   31.943180] CPU: 1 PID: 314 Comm: exp Not tainted 5.11.0 #2
[   31.944727] Hardware name: QEMU Standard PC (i440FX + PIIX, 1996), BIOS 1.15.0-1 04/01/2014
[   31.947030] Call Trace:
[   31.947719]  dump_stack+0x9c/0xcf
[   31.948669]  print_address_description.constprop.0+0x18/0x130
[   31.950266]  ? list_devices+0x4cd/0x4e0
[   31.951346]  kasan_report.cold+0x7f/0x10e
[   31.952467]  ? list_devices+0x4cd/0x4e0
[   31.953541]  list_devices+0x4cd/0x4e0
[   31.954579]  ? dm_copy_name_and_uuid+0x140/0x140
[   31.955845]  ctl_ioctl+0x3bd/0x940
[   31.956922]  ? dev_create+0x260/0x260
[   31.957996]  ? __x64_sys_openat+0x13d/0x1f0
[   31.959171]  ? ctl_ioctl+0x940/0x940
[   31.960187]  dm_ctl_ioctl+0x21/0x30
[   31.961166]  __x64_sys_ioctl+0x170/0x1d0
[   31.962274]  do_syscall_64+0x33/0x40
[   31.963263]  entry_SYSCALL_64_after_hwframe+0x44/0xa9
[   31.964683] RIP: 0033:0x447f0d
[   31.965531] Code: 28 c3 e8 86 1d 00 00 66 0f 1f 44 00 00 f3 0f 1e fa 48 89 f8 48 89 f7 48 89 d6 48 89 ca 4d 89 c2 4d 89 c8 4c 8b 4c 24 08 0f 05 <48> 3d 01 f0 ff ff 73 01 c3 48 c7 c1 b8 ff ff ff f7 d8 64 89 01 48
[   31.971121] RSP: 002b:00007ffe284a7e98 EFLAGS: 00000213 ORIG_RAX: 0000000000000010
[   31.973291] RAX: ffffffffffffffda RBX: 00007ffe284a80a8 RCX: 0000000000447f0d
[   31.975238] RDX: 0000200000000180 RSI: 00000000c138fd02 RDI: 0000000000000003
[   31.977273] RBP: 00007ffe284a7eb0 R08: 0000000600000000 R09: 0000000600000000
[   31.979246] R10: 0000000000000000 R11: 0000000000000213 R12: 0000000000000001
[   31.981273] R13: 00007ffe284a8098 R14: 00000000004c17d0 R15: 0000000000000001
[   31.983259]
[   31.983722] Allocated by task 314:
[   31.984709]  kasan_save_stack+0x1b/0x40
[   31.985812]  ____kasan_kmalloc.constprop.0+0x84/0xa0
[   31.987182]  kvmalloc_node+0x42/0xc0
[   31.988329]  ctl_ioctl+0x590/0x940
[   31.989533]  dm_ctl_ioctl+0x21/0x30
[   31.990590]  __x64_sys_ioctl+0x170/0x1d0
[   31.991896]  do_syscall_64+0x33/0x40
[   31.992942]  entry_SYSCALL_64_after_hwframe+0x44/0xa9
[   31.994406]
[   31.994843] The buggy address belongs to the object at ffff888008aafc00
[   31.994843]  which belongs to the cache kmalloc-512 of size 512
[   31.998375] The buggy address is located 312 bytes inside of
[   31.998375]  512-byte region [ffff888008aafc00, ffff888008aafe00)
[   32.001693] The buggy address belongs to the page:
[   32.003056] page:0000000002ab773d refcount:1 mapcount:0 mapping:0000000000000000 index:0xffff888008aac400 pfn:0x8aac
[   32.006876] head:0000000002ab773d order:2 compound_mapcount:0 compound_pincount:0
[   32.009554] flags: 0x100000000010200(slab|head)
[   32.010948] raw: 0100000000010200 ffffea00001af400 0000000400000004 ffff888006041280
[   32.013119] raw: ffff888008aac400 000000008010000e 00000001ffffffff 0000000000000000
[   32.015241] page dumped because: kasan: bad access detected
[   32.016867]
[   32.017338] Memory state around the buggy address:
[   32.018705]  ffff888008aafc00: 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00
[   32.020949]  ffff888008aafc80: 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00
[   32.023030] >ffff888008aafd00: 00 00 00 00 00 00 00 fc fc fc fc fc fc fc fc fc
[   32.025389]                                         ^
[   32.026855]  ffff888008aafd80: fc fc fc fc fc fc fc fc fc fc fc fc fc fc fc fc
[   32.028913]  ffff888008aafe00: fc fc fc fc fc fc fc fc fc fc fc fc fc fc fc fc
[   32.030897] ==================================================================
[   32.032885] Disabling lock debugging due to kernel taint
```

回到案发现场，可以看到这次的越界写由函数`list_devices`触发

```c
static int list_devices(struct file *filp, struct dm_ioctl *param, size_t param_size)
{
	unsigned int i;
	struct hash_cell *hc;
	size_t len, needed = 0;
	struct gendisk *disk;
	struct dm_name_list *orig_nl, *nl, *old_nl = NULL;
	uint32_t *event_nr;

	down_write(&_hash_lock);

	/*
	 * Loop through all the devices working out how much
	 * space we need.
	 */
	for (i = 0; i < NUM_BUCKETS; i++) {
		list_for_each_entry (hc, _name_buckets + i, name_list) {
			needed += align_val(offsetof(struct dm_name_list, name) + strlen(hc->name) + 1);
			needed += align_val(sizeof(uint32_t));
		}
	}

	/*
	 * Grab our output buffer.
	 */
	nl = orig_nl = get_result_buffer(param, param_size, &len);
	if (len < needed) {
		param->flags |= DM_BUFFER_FULL_FLAG;
		goto out;
	}
	param->data_size = param->data_start + needed;

	nl->dev = 0;	/* Flags no data */

	/*
	 * Now loop through filling out the names.
	 */
	for (i = 0; i < NUM_BUCKETS; i++) {
		list_for_each_entry (hc, _name_buckets + i, name_list) {
			if (old_nl)
				old_nl->next = (uint32_t) ((void *) nl -
							   (void *) old_nl);
			disk = dm_disk(hc->md);
			nl->dev = huge_encode_dev(disk_devt(disk));
			nl->next = 0;
			strcpy(nl->name, hc->name);

			old_nl = nl;
			event_nr = align_ptr(nl->name + strlen(hc->name) + 1);
			*event_nr = dm_get_event_nr(hc->md);
			nl = align_ptr(event_nr + 1);
		}
	}
	/*
	 * If mismatch happens, security may be compromised due to buffer
	 * overflow, so it's better to crash.
	 */
	BUG_ON((char *)nl - (char *)orig_nl != needed);

 out:
	up_write(&_hash_lock);
	return 0;
}
```

通过断点，可以发现漏洞触发时栈帧在`nl -> dev = 0`

![image-20261124220720868](C:\Users\10935\AppData\Roaming\Typora\typora-user-images\image-20261124220720868.png)

> `drivers/md/dm-ioctl.c:538 nl->dev = 0;	/* Flags no data */`

```shell
pwndbg> x/10gx 0xffff888006a01000 + 0x138
0xffff888006a01138:     0x0030303a33304130      0x0000000000000000
0xffff888006a01148:     0x0000000000000000      0x0000000000000000
0xffff888006a01158:     0x0000000000000000      0x0000000000000000
0xffff888006a01168:     0x0000000000000000      0x0000000000000000
0xffff888006a01178:     0x0000000000000000      0x0000000000000000
```

通过警告信息来看，这里被越界写入了

在进入`kasan_report`之前，这里的数据是"0A03:00"

而在漏洞触发之后，这里被越界写了8个`\x00`

```c
pwndbg> x/10gx 0xffff88800cd86000 + 0x138
0xffff88800cd86138:     0x0000000000000000      0x0000000000000000
0xffff88800cd86148:     0x0000000000000000      0x0000000000000000
0xffff88800cd86158:     0x0000000000000000      0x0000000000000000
0xffff88800cd86168:     0x0000000000000000      0x0000000000000000
0xffff88800cd86178:     0x0000000000000000      0x0000000000000000
```

漏洞触发应该就是这里了

![image-20261124223917178](C:\Users\10935\AppData\Roaming\Typora\typora-user-images\image-20261124223917178.png)

此时内存的数据为随机值`\x24`，之后执行漏洞代码，越界写入8个`\x00`，触发越界写警告

## 二.调用链分析

根据报告我们可以知道该环境下最终会进入`ctl_ioctl`

```c
static int ctl_ioctl(struct file *file, uint command, struct dm_ioctl __user *user)
{
	int r = 0;
	int ioctl_flags;
	int param_flags;
	unsigned int cmd;
	struct dm_ioctl *param;
	ioctl_fn fn = NULL;
	size_t input_param_size;
	struct dm_ioctl param_kernel;

	/* only root can play with this */
	if (!capable(CAP_SYS_ADMIN))
		return -EACCES;

	if (_IOC_TYPE(command) != DM_IOCTL)
		return -ENOTTY;

	cmd = _IOC_NR(command);

	/*
	 * Check the interface version passed in.  This also
	 * writes out the kernel's interface version.
	 */
	r = check_version(cmd, user);
	if (r)
		return r;

	/*
	 * Nothing more to do for the version command.
	 */
	if (cmd == DM_VERSION_CMD)
		return 0;

	fn = lookup_ioctl(cmd, &ioctl_flags);
	if (!fn) {
		DMWARN("dm_ctl_ioctl: unknown command 0x%x", command);
		return -ENOTTY;
	}

	/*
	 * Copy the parameters into kernel space.
	 */
	r = copy_params(user, &param_kernel, ioctl_flags, &param, &param_flags);

	if (r)
		return r;

	input_param_size = param->data_size;
	r = validate_params(cmd, param);
	if (r)
		goto out;

	param->data_size = offsetof(struct dm_ioctl, data);
	r = fn(file, param, input_param_size);
    
    //...
}
```

错误报告生成代码传入的参数为`command = 0xc138fd02`

```c
#define _IOC_NRBITS	8
#define _IOC_NRMASK	((1 << _IOC_NRBITS)-1)
#define _IOC_NRSHIFT	0
#define _IOC_NR(nr)		(((nr) >> _IOC_NRSHIFT) & _IOC_NRMASK)
0xc138fd02 & ((1 << 8) - 1) = 0xc138fd02 & 0xFF = 0x02
```

得到`cmd = DM_LIST_DEVICES_CMD`，因此会进入`list_devices`分支

```c
enum {
	/* Top level cmds */
	DM_VERSION_CMD = 0,
	DM_REMOVE_ALL_CMD,
	DM_LIST_DEVICES_CMD,

	/* device level cmds */
	DM_DEV_CREATE_CMD,
	DM_DEV_REMOVE_CMD,
	DM_DEV_RENAME_CMD,
	DM_DEV_SUSPEND_CMD,
	DM_DEV_STATUS_CMD,
	DM_DEV_WAIT_CMD,

	/* Table level cmds */
	DM_TABLE_LOAD_CMD,
	DM_TABLE_CLEAR_CMD,
	DM_TABLE_DEPS_CMD,
	DM_TABLE_STATUS_CMD,

	/* Added later */
	DM_LIST_VERSIONS_CMD,
	DM_TARGET_MSG_CMD,
	DM_DEV_SET_GEOMETRY_CMD,
	DM_DEV_ARM_POLL_CMD,
	DM_GET_TARGET_VERSION_CMD,
};
static ioctl_fn lookup_ioctl(unsigned int cmd, int *ioctl_flags)
{
	static const struct {
		int cmd;
		int flags;
		ioctl_fn fn;
	} _ioctls[] = {
		{DM_VERSION_CMD, 0, NULL}, /* version is dealt with elsewhere */
		{DM_REMOVE_ALL_CMD, IOCTL_FLAGS_NO_PARAMS | IOCTL_FLAGS_ISSUE_GLOBAL_EVENT, remove_all},
		{DM_LIST_DEVICES_CMD, 0, list_devices},

		{DM_DEV_CREATE_CMD, IOCTL_FLAGS_NO_PARAMS | IOCTL_FLAGS_ISSUE_GLOBAL_EVENT, dev_create},
		{DM_DEV_REMOVE_CMD, IOCTL_FLAGS_NO_PARAMS | IOCTL_FLAGS_ISSUE_GLOBAL_EVENT, dev_remove},
		{DM_DEV_RENAME_CMD, IOCTL_FLAGS_ISSUE_GLOBAL_EVENT, dev_rename},
		{DM_DEV_SUSPEND_CMD, IOCTL_FLAGS_NO_PARAMS, dev_suspend},
		{DM_DEV_STATUS_CMD, IOCTL_FLAGS_NO_PARAMS, dev_status},
		{DM_DEV_WAIT_CMD, 0, dev_wait},

		{DM_TABLE_LOAD_CMD, 0, table_load},
		{DM_TABLE_CLEAR_CMD, IOCTL_FLAGS_NO_PARAMS, table_clear},
		{DM_TABLE_DEPS_CMD, 0, table_deps},
		{DM_TABLE_STATUS_CMD, 0, table_status},

		{DM_LIST_VERSIONS_CMD, 0, list_versions},

		{DM_TARGET_MSG_CMD, 0, target_message},
		{DM_DEV_SET_GEOMETRY_CMD, 0, dev_set_geometry},
		{DM_DEV_ARM_POLL, IOCTL_FLAGS_NO_PARAMS, dev_arm_poll},
		{DM_GET_TARGET_VERSION, 0, get_target_version},
	};

	if (unlikely(cmd >= ARRAY_SIZE(_ioctls)))
		return NULL;

	*ioctl_flags = _ioctls[cmd].flags;
	return _ioctls[cmd].fn;
}

```

之后进入函数`copy_params`用于配置`list_devices`的参数`struct dm_ioctl *param`

> `offsetof(struct dm_ioctl, data)`即取`data`在`struct dm_ioctl`中的偏移量，**实测为0x131**
>
> ```asm
> b► 0xffffffff82b3e704 <ctl_ioctl+452>    mov    edx, 0x131            EDX => 0x131
>    0xffffffff82b3e709 <ctl_ioctl+457>    mov    rsi, rbp              RSI => 0x200000000180
>    0xffffffff82b3e70c <ctl_ioctl+460>    lea    r14, [rsp + 0x68]     R14 => 0xffff8880092cfd18
>    0xffffffff82b3e711 <ctl_ioctl+465>    mov    rdi, r14              RDI => 0xffff8880092cfd18
>    0xffffffff82b3e714 <ctl_ioctl+468>    call   0xffffffff81cffdb0          <_copy_from_user>
> ```
>
> ```c
> struct dm_ioctl {
> 	/*
> 	 * The version number is made up of three parts:
> 	 * major - no backward or forward compatibility,
> 	 * minor - only backwards compatible,
> 	 * patch - both backwards and forwards compatible.
> 	 *
> 	 * All clients of the ioctl interface should fill in the
> 	 * version number of the interface that they were
> 	 * compiled with.
> 	 *
> 	 * All recognised ioctl commands (ie. those that don't
> 	 * return -ENOTTY) fill out this field, even if the
> 	 * command failed.
> 	 */
> 	__u32 version[3];	/* in/out */
> 	__u32 data_size;	/* total size of data passed in
> 				 * including this struct */
> 
> 	__u32 data_start;	/* offset to start of data
> 				 * relative to start of this struct */
> 
> 	__u32 target_count;	/* in/out */
> 	__s32 open_count;	/* out */
> 	__u32 flags;		/* in/out */
> 
> 	/*
> 	 * event_nr holds either the event number (input and output) or the
> 	 * udev cookie value (input only).
> 	 * The DM_DEV_WAIT ioctl takes an event number as input.
> 	 * The DM_SUSPEND, DM_DEV_REMOVE and DM_DEV_RENAME ioctls
> 	 * use the field as a cookie to return in the DM_COOKIE
> 	 * variable with the uevents they issue.
> 	 * For output, the ioctls return the event number, not the cookie.
> 	 */
> 	__u32 event_nr;      	/* in/out */
> 	__u32 padding;
> 
> 	__u64 dev;		/* in/out */
> 
> 	char name[DM_NAME_LEN];	/* device name */
> 	char uuid[DM_UUID_LEN];	/* unique identifier for
> 				 * the block device */
> 	char data[7];		/* padding or data */
> };
> 
> ```

```c
static int copy_params(struct dm_ioctl __user *user, struct dm_ioctl *param_kernel,
		       int ioctl_flags, struct dm_ioctl **param, int *param_flags)
{
	struct dm_ioctl *dmi;
	int secure_data;
	const size_t minimum_data_size = offsetof(struct dm_ioctl, data); //0x131
	unsigned noio_flag;

	if (copy_from_user(param_kernel, user, minimum_data_size))
		return -EFAULT;

	if (param_kernel->data_size < minimum_data_size)  //要求user -> data_size >= data_size
		return -EINVAL;

	secure_data = param_kernel->flags & DM_SECURE_DATA_FLAG;

	*param_flags = secure_data ? DM_WIPE_BUFFER : 0;

	if (ioctl_flags & IOCTL_FLAGS_NO_PARAMS) {
		dmi = param_kernel;
		dmi->data_size = minimum_data_size;
		goto data_copied;
	}

	/*
	 * Use __GFP_HIGH to avoid low memory issues when a device is
	 * suspended and the ioctl is needed to resume it.
	 * Use kmalloc() rather than vmalloc() when we can.
	 */
	dmi = NULL;
	noio_flag = memalloc_noio_save();
	dmi = kvmalloc(param_kernel->data_size, GFP_KERNEL | __GFP_HIGH);
	memalloc_noio_restore(noio_flag);

	if (!dmi) {
		if (secure_data && clear_user(user, param_kernel->data_size))
			return -EFAULT;
		return -ENOMEM;
	}

	*param_flags |= DM_PARAMS_MALLOC;

	/* Copy from param_kernel (which was already copied from user) */
	memcpy(dmi, param_kernel, minimum_data_size);

	if (copy_from_user(&dmi->data, (char __user *)user + minimum_data_size,
			   param_kernel->data_size - minimum_data_size))
		goto bad;
data_copied:
	/* Wipe the user buffer so we do not return it to userspace */
	if (secure_data && clear_user(user, param_kernel->data_size))
		goto bad;

	*param = dmi;
	return 0;

bad:
	free_params(dmi, param_kernel->data_size, *param_flags);

	return -EFAULT;
}
```

通过函数可以看出，我们传入的参数`struct dm_ioctl user`**要求`user -> data_size >= minimum_data_size`**

> `minimum_data_size`在该环境下**固定为0x131**
>
> ```c
> if (param_kernel->data_size < minimum_data_size)  //要求user -> data_size >= data_size
> 		return -EINVAL;
> ```

其中`param`由`kvmalloc(user -> data_size)`申请，**因此申请的最小`object`也来自于`kmalloc - 512`**

`param`的数据`data_size`字节完全拷贝于`user`

```c
memcpy(dmi, param_kernel, minimum_data_size);
copy_from_user(&dmi->data, (char __user *)user + minimum_data_size,
			   param_kernel->data_size - minimum_data_size);
```

但是在进入函数`list_devices`之前，`param -> data_size`被赋值为`0x131`

而用户传入的参数`user -> data_size`被赋值给`input_param_size`作为`argv 3`进入`list_devices`

```c
input_param_size = param->data_size;
param->data_size = offsetof(struct dm_ioctl, data);
r = fn(file, param, input_param_size);
```

## 三."漏洞"分析

我们先试试修改参数，将`param_size`修改为`0x1f8 = 512 - 8`
```gdb
pwndbg> bt
#0  list_devices (filp=<optimized out>, param=0xffff88800638f800, param_size=0x1f8) at drivers/md/dm-ioctl.c:538
```

而汇编中，实际上仍然是向`slab + 0x138`写0

```asm
b► 0xffffffff82b3b22c <list_devices+364>    movabs rax, 0xdffffc0000000000        RAX => 0xdffffc0000000000                                                                        
   0xffffffff82b3b236 <list_devices+374>    shr    rdx, 3                                                                                                                          
   0xffffffff82b3b23a <list_devices+378>    cmp    byte ptr [rdx + rax], 0        0 - 0     EFLAGS => 0x246 [ cf PF af ZF sf IF df of iopl:00 ac ]                                 
   0xffffffff82b3b23e <list_devices+382>  ✘ jne    0xffffffff82b3b583          <list_devices+1219>                                                                                 
                                                                                                                                                                                   
   0xffffffff82b3b244 <list_devices+388>    mov    rax, qword ptr [rsp + 8]     RAX, [0xffff888008267c68] => 0xffff88800638f938 ◂— 0                                               
   0xffffffff82b3b249 <list_devices+393>    xor    r13d, r13d                   R13D => 0                                                                                          
   0xffffffff82b3b24c <list_devices+396>    movabs rbx, 0xdffffc0000000000      RBX => 0xdffffc0000000000                                                                          
   0xffffffff82b3b256 <list_devices+406>    mov    qword ptr [rax], 0           [0xffff88800638f938] <= 0 
   #here!!!
```

所以这次没有触发越界写

而经过我们刚刚调用链的分析，**有意减小传入参数`data_size`也是不可取的**

在`list_devices`中，`nl = orig_nl = get_result_buffer(param, param_size, &len)`

```c
static void *get_result_buffer(struct dm_ioctl *param, size_t param_size,
			       size_t *len)
{
	param->data_start = align_ptr(param + 1) - (void *) param; //该计算固定为0x138

	if (param->data_start < param_size)
		*len = param_size - param->data_start;
	else
		*len = 0;

	return ((void *) param) + param->data_start; //则&nl = object + 0x138
}
```

因此只要我们传入参数`user -> data_size`在区间[0x131, 0x13f]内就能触发`kasan_report`

因为`nl -> dev = 0`会在`param + 0x138`写8字节

> `struct dm_name_list`中`dev`的偏移为0

**而`kasan`认为`kvmalloc`分配的缓冲区只有`data_size`字节，因此会发生溢出**

但实际上！！！！`user -> data_size`的硬性要求是必须满足`data_size >= 0x131`！！！！

这意味着`kvmalloc`拿到的最小`object`也是取自`kmalloc - 512`，即使溢出也只能发生在`object`内部

**所以这一切的一切都源自于`kvmalloc`的误判**，这根本不算是什么漏洞😡

而更重要的是，这一切的一切都需要打开`/dev/mapper`下的设备，这样我们才能走`dm-ioctl`

比如`/dev/mapper/control`，但`/dev/mapper/control`只有`root`权限能打开

```sh
text@syzkaller:/$ ls -l /dev/mapper/control
crw-------. 1 root root 10, 236 Nov 24 12:46 /dev/mapper/control
```

## 四.意义不明的复现

> 我们可以拿去骗`kasan`玩(

```c
#include <stdio.h>
#include <stdlib.h>
#include <fcntl.h>
#include <unistd.h>
#include <sys/ioctl.h>
int main(){
        int fd = open("/dev/mapper/control", O_RDONLY);
        int user[0x138/4];
        user[0] = 4;
        user[1] = 0;
        user[2] = 0;
        user[3] = 0x131;
        ioctl(fd, 0xfd02, &user);
        close(fd);
        return 0;
}
```


