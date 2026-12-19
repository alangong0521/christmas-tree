export class GestureManager {
  constructor(_video, callbacks) {
    this.cb = callbacks
    this.status = 'off'
  }

  async start() {
    this.status = 'error'
    this.cb.onStatus?.('error', '离线单文件 HTML 不含摄像头手势，请运行 npm run dev 在本地服务中体验手势控制。')
  }

  stop() {
    this.status = 'off'
    this.cb.onStatus?.('off', '离线模式')
  }
}
