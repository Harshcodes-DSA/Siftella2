declare module '@micropython/micropython-webassembly-pyscript' {
  export function loadMicroPython(options:{url:string,heapsize:number}):Promise<{
    globals:{get:(name:string)=>unknown,set:(name:string,value:string)=>void}
    runPython:(source:string)=>unknown
  }>
}
