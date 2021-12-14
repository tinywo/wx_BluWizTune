const app = getApp()

function inArray(arr, key, val) {
  for (let i = 0; i < arr.length; i++) {
    if (arr[i][key] === val) {
      return i;
    }
  }
  return -1;
}

// ArrayBuffer转16进度字符串示例
function ab2hex(buffer) {
  var hexArr = Array.prototype.map.call(
    new Uint8Array(buffer),
    function (bit) {
      return ('00' + bit.toString(16)).slice(-2)
    }
  )
  return hexArr.join('');
}

Page({
  data: {
    devices: [{
      deviceId: '31321',
      name: '小度音箱'
    }, {
      deviceId: '31321',
      name: '小度音箱'
    }],
    connected: false,
    chs: [],
    steps: [{
        text: '选择设备',
        desc: '进行中',
      },
      {
        text: '配置网络',
        desc: '未完成',
      },
      {
        text: '配置完成',
        desc: '未完成',
      }
    ],
    active: 1,
    wifiList: [{
      SSID: "Redmi_291C",
      BSSID: "8c:de:f9:eb:9f:83",
      secure: true
    }, {
      SSID: "Redmi_291C",
      BSSID: "8c:de:f9:eb:9f:83",
      secure: true
    }, {
      SSID: "Redmi_291C",
      BSSID: "8c:de:f9:eb:9f:83",
      secure: true
    }],
    ssid: '爷不让你用WiFi',
    show: true,
    password: ''
  },
  onLoad: function (options) {
    this.openBluetoothAdapter();
  },
  onUnload() {
    this.stopSearch();
  },
  openBluetoothAdapter() {
    wx.openBluetoothAdapter({
      success: (res) => {
        console.log('openBluetoothAdapter success', res)
        this.startBluetoothDevicesDiscovery()
      },
      fail: (res) => {
        if (res.errCode === 10001) {
          wx.onBluetoothAdapterStateChange(function (res) {
            console.log('onBluetoothAdapterStateChange', res)
            if (res.available) {
              this.startBluetoothDevicesDiscovery()
            }
          })
        }
      }
    })
  },
  getBluetoothAdapterState() {
    wx.getBluetoothAdapterState({
      success: (res) => {
        console.log('getBluetoothAdapterState', res)
        if (res.discovering) {
          this.onBluetoothDeviceFound()
        } else if (res.available) {
          this.startBluetoothDevicesDiscovery()
        }
      }
    })
  },
  startBluetoothDevicesDiscovery() {
    if (this._discoveryStarted) {
      return
    }
    this._discoveryStarted = true
    wx.startBluetoothDevicesDiscovery({
      allowDuplicatesKey: true,
      success: (res) => {
        console.log('startBluetoothDevicesDiscovery success', res)
        this.onBluetoothDeviceFound()
      },
    })
  },
  stopBluetoothDevicesDiscovery() {
    wx.stopBluetoothDevicesDiscovery()
  },
  onBluetoothDeviceFound() {
    wx.onBluetoothDeviceFound((res) => {
      res.devices.forEach(device => {
        if (!device.name && !device.localName) {
          return
        }
        const foundDevices = this.data.devices
        const idx = inArray(foundDevices, 'deviceId', device.deviceId)
        const data = {}
        if (idx === -1) {
          data[`devices[${foundDevices.length}]`] = device
        } else {
          data[`devices[${idx}]`] = device
        }
        this.setData(data)
      })
    })
  },
  createBLEConnection(e) {
    const ds = e.currentTarget.dataset
    const deviceId = ds.deviceId
    const name = ds.name
    wx.createBLEConnection({
      deviceId,
      success: (res) => {
        this.setData({
          active: 1,
          //connected: true,
          name,
          deviceId,
        })
        this.getBLEDeviceServices(deviceId)
      }
    })
    this.stopBluetoothDevicesDiscovery()
  },
  closeBLEConnection() {
    wx.closeBLEConnection({
      deviceId: this.data.deviceId
    })
    this.setData({
      connected: false,
      chs: [],
      canWrite: false,
    })
  },
  getBLEDeviceServices(deviceId) {
    wx.getBLEDeviceServices({
      deviceId,
      success: (res) => {
        for (let i = 0; i < res.services.length; i++) {
          if (res.services[i].isPrimary) {
            this.getBLEDeviceCharacteristics(deviceId, res.services[i].uuid)
            return
          }
        }
      }
    })
  },
  getBLEDeviceCharacteristics(deviceId, serviceId) {
    wx.getBLEDeviceCharacteristics({
      deviceId,
      serviceId,
      success: (res) => {
        console.log('getBLEDeviceCharacteristics success', res.characteristics)
        for (let i = 0; i < res.characteristics.length; i++) {
          let item = res.characteristics[i]
          if (item.properties.read) {
            wx.readBLECharacteristicValue({
              deviceId,
              serviceId,
              characteristicId: item.uuid,
            })
          }
          if (item.properties.write) {
            this.setData({
              canWrite: true
            })
            this._deviceId = deviceId
            this._serviceId = serviceId
            this._characteristicId = item.uuid
            this.writeBLECharacteristicValue()
          }
          if (item.properties.notify || item.properties.indicate) {
            wx.notifyBLECharacteristicValueChange({
              deviceId,
              serviceId,
              characteristicId: item.uuid,
              state: true,
            })
          }
        }
      },
      fail(res) {
        console.error('getBLEDeviceCharacteristics', res)
      }
    })
    // 操作之前先监听，保证第一时间获取数据
    wx.onBLECharacteristicValueChange((characteristic) => {
      const idx = inArray(this.data.chs, 'uuid', characteristic.characteristicId)
      const data = {}
      if (idx === -1) {
        data[`chs[${this.data.chs.length}]`] = {
          uuid: characteristic.characteristicId,
          value: ab2hex(characteristic.value)
        }
      } else {
        data[`chs[${idx}]`] = {
          uuid: characteristic.characteristicId,
          value: ab2hex(characteristic.value)
        }
      }
      // data[`chs[${this.data.chs.length}]`] = {
      //   uuid: characteristic.characteristicId,
      //   value: ab2hex(characteristic.value)
      // }
      this.setData(data)
    })
  },
  writeBLECharacteristicValue() {
    // 向蓝牙设备发送一个0x00的16进制数据
    let buffer = new ArrayBuffer(1)
    let dataView = new DataView(buffer)
    dataView.setUint8(0, Math.random() * 255 | 0)
    wx.writeBLECharacteristicValue({
      deviceId: this._deviceId,
      serviceId: this._serviceId,
      characteristicId: this._characteristicId,
      value: buffer,
    })
  },
  closeBluetoothAdapter() {
    wx.closeBluetoothAdapter()
    this._discoveryStarted = false
  },
  // 获取WiFi列表
  getWifi() {
    this.setData({
      ssid: []
    })
    wx.startWifi({
      success: () => {
        wx.onGetWifiList((result) => {
          console.log(result.wifiList)
          const wifiList = result.wifiList
            .sort((a, b) => b.signalStrength - a.signalStrength).map(wifi => {
              const strength = Math.ceil(wifi.signalStrength * 4)
              // SSID 不为空
              if (wifi.SSID !== '' && this.wifiList.include(wifi.SSID)) {
                return Object.assign(wifi.SSID, {
                  strength
                })
              }
            })
          console.log(wifiList);
        })
      },
    })
  },
  restartGetWifi() {
    wx.stopWifi();
    this.getWifi();
  },
  startSearch() {
    this.setData({
      ssid: []
    })
    const getWifiList = () => {
      wx.getWifiList({
        success: (res) => {
          wx.onGetWifiList((res) => {
            console.log(res.wifiList)
            const wifiList = res.wifiList
              .sort((a, b) => b.signalStrength - a.signalStrength)
              .map(wifi => {
                const strength = Math.ceil(wifi.signalStrength * 4)
                if (wifi.SSID !== '') {
                  return Object.assign(wifi, {
                    strength
                  })
                }
              })
            this.setData({
              wifiList
            })
          })
        },
        fail(err) {
          console.error(err);
        }
      })
    }

    const startWifi = () => {
      wx.startWifi({
        success: getWifiList,
        fail(err) {
          console.error(err);
        }
      })
    }

    wx.getSystemInfo({
      success(res) {
        const isIOS = res.platform === 'ios'
        if (isIOS) {
          wx.showModal({
            title: '提示',
            content: '由于系统限制，iOS用户请手动进入系统WiFi页面，然后返回小程序。',
            showCancel: false,
            success() {
              startWifi()
            }
          })
          return
        }
        startWifi()
      }
    })

  },
  stopSearch() {
    wx.stopWifi({
      success(res) {
        console.log(res);
      },
      fail(err) {
        console.error(err);
      }
    })
  },
  // 选择WiFi
  chooseWifi(e) {
    const ds = e.currentTarget.dataset
    this.setData({
      ssid: ds.deviceSsid
    })
    //const deviceId = ds.deviceId
    //const name = ds.name
    /*
    wx.createBLEConnection({
      deviceId,
      success: (res) => {
        this.setData({
          active: 1,
          //connected: true,
          name,
          deviceId,
        })
        this.getBLEDeviceServices(deviceId)
      }
    })
    this.stopBluetoothDevicesDiscovery()
    */
    console.log(ds)
  },
  // 更改WiFi密码
  changeWifiPassword(event) {
    console.log(event.detail)
  },
  // 关闭弹框
  onClose() {
    this.setData({
      show: false,
      ssid: '',
      password: ''
    })
  }
})