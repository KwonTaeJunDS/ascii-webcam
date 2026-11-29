export class StartScreen {
  camera='> CAMERA ........ CONNECTING';
  models='> LOADING MODELS [..........] 0/4';
  error='';
  ready=false;
  constructor(private element:HTMLElement){this.render();}
  render():void{this.element.textContent=`ASCII WEBCAM\n\n${this.camera}\n${this.models}\n\n${this.error?'> '+this.error:this.ready?'> PRESS ENTER':'> PLEASE WAIT'}`;}
  fail(error:unknown):void{this.error=error instanceof Error?error.message:String(error);if(error instanceof DOMException){if(error.name==='NotAllowedError')this.error='CAMERA ACCESS DENIED — Chrome 주소창 카메라 아이콘에서 허용 후 새로고침';if(error.name==='NotFoundError')this.error='NO CAMERA FOUND';}this.render();}
  hide():void{this.element.hidden=true;}
}
