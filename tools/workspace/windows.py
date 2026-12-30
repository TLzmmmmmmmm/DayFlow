"""Win32 process containment and non-following file access. No terminate rights."""
import ctypes as c
from ctypes import wintypes as w
from contextlib import contextmanager, ExitStack
import os
import stat

kernel=c.WinDLL('kernel32',use_last_error=True)
def api(name,result,*args):
    f=getattr(kernel,name)
    f.restype=result
    f.argtypes=args
    return f

def check(value):
    if not value or value==w.HANDLE(-1).value:
        raise c.WinError(c.get_last_error())
    return value

close=api('CloseHandle',w.BOOL,w.HANDLE)
create=api('CreateFileW',w.HANDLE,w.LPCWSTR,w.DWORD,w.DWORD,w.LPVOID,w.DWORD,w.DWORD,w.HANDLE)
attrs=api('GetFileAttributesW',w.DWORD,w.LPCWSTR)
class Info(c.Structure):
    _fields_=[('attrs',w.DWORD),('created',w.FILETIME),('access',w.FILETIME),('modified',w.FILETIME),
              ('volume',w.DWORD),('high',w.DWORD),('low',w.DWORD),('links',w.DWORD),('hi',w.DWORD),('lo',w.DWORD)]
getinfo=api('GetFileInformationByHandle',w.BOOL,w.HANDLE,c.POINTER(Info))

def info(handle):
    value=Info()
    check(getinfo(handle,c.byref(value)))
    if value.attrs & stat.FILE_ATTRIBUTE_REPARSE_POINT:
        raise ValueError('reparse point')
    return value

@contextmanager
def opened(path,access=0,share=3):
    # BACKUP_SEMANTICS permits directories. OPEN_REPARSE_POINT opens the
    # link itself, without resolving it. No FILE_SHARE_DELETE on ancestors.
    h=check(create(str(path),access,share,None,3,0x02200000,None))
    try:
        yield h,info(h)
    finally:
        close(h)

@contextmanager
def pinned(path):
    if not path.is_absolute() or len(path.drive)!=2 or '..' in path.parts:
        raise ValueError('local absolute paths only')
    with ExitStack() as pins:
        for part in [*reversed(path.parents),path]:
            if part==path.anchor or part.parent==part:
                continue
            _,v=pins.enter_context(opened(part))
            if not v.attrs & stat.FILE_ATTRIBUTE_DIRECTORY:
                raise ValueError('not a directory')
        yield

def safe_stat(path):
    s=os.lstat(path)
    if s.st_file_attributes & stat.FILE_ATTRIBUTE_REPARSE_POINT:
        raise ValueError('link or reparse point: '+str(path))
    if not stat.S_ISDIR(s.st_mode) and (not stat.S_ISREG(s.st_mode) or s.st_nlink!=1):
        raise ValueError('non-regular file or hard link: '+str(path))
    return s

class Accounting(c.Structure):
    _fields_=[('ticks',c.c_int64*4),('faults',w.DWORD),('total',w.DWORD),('active',w.DWORD),('terminated',w.DWORD)]

class Job:
    def __init__(self):
        self.handle=check(api('CreateJobObjectW',w.HANDLE,w.LPVOID,w.LPCWSTR)(None,None))
    def attach(self,process):
        check(api('AssignProcessToJobObject',w.BOOL,w.HANDLE,w.HANDLE)(self.handle,int(process._handle)))
    def count(self):
        data=Accounting()
        check(api('QueryInformationJobObject',w.BOOL,w.HANDLE,c.c_int,w.LPVOID,w.DWORD,w.LPVOID)(
            self.handle,1,c.byref(data),c.sizeof(data),None))
        return data.active
    def close(self):
        close(self.handle)

def process_status(pid):
    h=api('OpenProcess',w.HANDLE,w.DWORD,w.BOOL,w.DWORD)(0x100000,False,pid)
    if not h:
        return 'absent' if c.get_last_error()==87 else 'unknown'
    try:
        return {258:'active or reused',0:'exited'}.get(api('WaitForSingleObject',w.DWORD,w.HANDLE,w.DWORD)(h,0),'unknown')
    finally:
        close(h)
