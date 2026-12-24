// pins.mjs — each board's pins, by name, in the order they sit on its headers, copied from
// the vendors' own published pinouts. Small data, credited here; the code that uses it is our own (hardware.mjs, circuit.mjs). Wrong pin labels are worse than none: change a
// name only from a vendor's own table, and say which.
//
// A pin: { name (as the source prints it), role, volts?, aliases? }. Roles, for the circuit check:
//   gnd     ground
//   power   a supply pin (volts: what it gives); `in: true` when it is meant to be fed (VIN)
//   gpio    an input/output pin at the board's logic level
//   input   input only (it cannot drive anything)
//   flash   wired to the board's own flash memory: not for the circuit
//   other   reset, enable, reference and unconnected pins
// `limits` (mA): what one pin should give (`pin`), at most (`pinMax`), all of them together (`total`), from the same
// documents. `logic`: the pins' level in volts; `fiveVolt: false` means 5 V on a pin damages it.

const pin = (name, role, extra = {}) => ({ name, role, ...extra })
const gpio = (name, ...aliases) => pin(name, 'gpio', aliases.length ? { aliases } : {})

export const BOARD_PINS = Object.freeze({
  // ESP32-DevKitC V4, headers J2 and J3, pin 1 of both at the antenna end (the figure's name order). Source: Espressif,
  // ESP32-DevKitC V4 User Guide, "Header Block" table, https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32/esp32-devkitc/user_guide.html
  // (esp-dev-kits docs/en/esp32-devkitc/user_guide.rst). Aliases are the GPIO numbers in the table's function column.
  // D0–D3, CMD and CLK talk to the flash ("Avoid using these pins"). Limits: ESP32 Series Datasheet v5.3, Table 5-3
  // (IOH 40 mA source at the strongest drive, typical, falling toward 29 mA as more pins source; IOL 28 mA sink; it
  // gives no separate recommended figure), and Espressif's ESP-FAQ: "The voltage tolerance of GPIO is 3.6 V."
  esp32: {
    logic: 3.3, fiveVolt: false, limits: { pinMax: 40, sink: 28 },
    sources: ['https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32/esp32-devkitc/user_guide.html', 'https://www.espressif.com/sites/default/files/documentation/esp32_datasheet_en.pdf', 'https://docs.espressif.com/projects/esp-faq/en/latest/hardware-related/hardware-design.html'],
    headers: [
      [pin('3V3', 'power', { volts: 3.3 }), pin('EN', 'other'), pin('VP', 'input', { aliases: ['GPIO36', 'IO36'] }), pin('VN', 'input', { aliases: ['GPIO39', 'IO39'] }),
        pin('IO34', 'input', { aliases: ['GPIO34'] }), pin('IO35', 'input', { aliases: ['GPIO35'] }), gpio('IO32', 'GPIO32'), gpio('IO33', 'GPIO33'), gpio('IO25', 'GPIO25'),
        gpio('IO26', 'GPIO26'), gpio('IO27', 'GPIO27'), gpio('IO14', 'GPIO14'), gpio('IO12', 'GPIO12'), pin('GND', 'gnd'), gpio('IO13', 'GPIO13'),
        pin('D2', 'flash', { aliases: ['GPIO9', 'IO9'] }), pin('D3', 'flash', { aliases: ['GPIO10', 'IO10'] }), pin('CMD', 'flash', { aliases: ['GPIO11', 'IO11'] }), pin('5V', 'power', { volts: 5 })],
      [pin('GND', 'gnd'), gpio('IO23', 'GPIO23'), gpio('IO22', 'GPIO22'), gpio('TX', 'GPIO1', 'IO1'), gpio('RX', 'GPIO3', 'IO3'), gpio('IO21', 'GPIO21'), pin('GND', 'gnd'),
        gpio('IO19', 'GPIO19'), gpio('IO18', 'GPIO18'), gpio('IO5', 'GPIO5'), gpio('IO17', 'GPIO17'), gpio('IO16', 'GPIO16'), gpio('IO4', 'GPIO4'), gpio('IO0', 'GPIO0'),
        gpio('IO2', 'GPIO2'), gpio('IO15', 'GPIO15'), pin('D1', 'flash', { aliases: ['GPIO8', 'IO8'] }), pin('D0', 'flash', { aliases: ['GPIO7', 'IO7'] }), pin('CLK', 'flash', { aliases: ['GPIO6', 'IO6'] })]
    ]
  },
  // Arduino UNO Rev3 (A000066): names from the datasheet's pinout figure (page 9), the order along each header from the
  // same figure (power header's NC at the USB end; the 10-pin digital header's SCL at the USB end, D0 at the far end).
  // Source: https://docs.arduino.cc/resources/datasheets/A000066-datasheet.pdf. Limits: "DC Current per I/O Pin: 20 mA"
  // (docs.arduino.cc Tech Specs); 40 mA must never be exceeded (ATmega328P datasheet DS40002061B §29.1, Absolute
  // Maximum Ratings: "DC Current per I/O Pin 40.0mA"; "DC Current VCC and GND Pins 200.0mA").
  uno: {
    logic: 5, fiveVolt: true, limits: { pin: 20, pinMax: 40, total: 200 },
    sources: ['https://docs.arduino.cc/resources/datasheets/A000066-datasheet.pdf', 'https://ww1.microchip.com/downloads/aemDocuments/documents/MCU08/ProductDocuments/DataSheets/ATmega48A-PA-88A-PA-168A-PA-328-P-DS-DS40002061B.pdf'],
    headers: [
      [gpio('D0', '0', 'RX', 'D0/RX'), gpio('D1', '1', 'TX', 'D1/TX'), gpio('D2', '2'), gpio('D3', '3', '~D3'), gpio('D4', '4'), gpio('D5', '5', '~D5'), gpio('D6', '6', '~D6'), gpio('D7', '7')],
      [gpio('D8', '8'), gpio('D9', '9', '~D9'), gpio('D10', '10', '~D10', 'SS'), gpio('D11', '11', '~D11', 'MOSI'), gpio('D12', '12', 'MISO'), gpio('D13', '13', 'SCK'), pin('GND', 'gnd'), pin('AREF', 'other'),
        gpio('SDA', 'D18', 'D18/SDA'), gpio('SCL', 'D19', 'D19/SCL')],
      [pin('NC', 'other'), pin('IOREF', 'power', { volts: 5 }), pin('RESET', 'other'), pin('+3V3', 'power', { volts: 3.3, aliases: ['3V3', '3.3V'] }), pin('+5V', 'power', { volts: 5, aliases: ['5V'] }),
        pin('GND', 'gnd'), pin('GND', 'gnd'), pin('VIN', 'power', { in: true })],
      [gpio('A0', 'D14'), gpio('A1', 'D15'), gpio('A2', 'D16'), gpio('A3', 'D17'), gpio('A4', 'A4/SDA'), gpio('A5', 'A5/SCL')]
    ]
  },
  // Raspberry Pi 40-pin GPIO header, physical pins 1–40 (odd pins on the inner row, pin 1 at the end away from the
  // ports). Names as the current documentation prints them (GP2, not GPIO2; aliases keep the older forms and the
  // physical pin numbers). Source: https://www.raspberrypi.com/documentation/computers/raspberry-pi.html#gpio
  // ("GPIO and the 40-pin header"): "Raspberry Pi GPIO pins operate at 3.3 V and aren't 5 V tolerant"; "An individual
  // GPIO pin can supply up to 16 mA … all GPIO pins combined … a maximum total current of 50 mA."
  pi: {
    logic: 3.3, fiveVolt: false, limits: { pin: 16, pinMax: 16, total: 50 },
    sources: ['https://www.raspberrypi.com/documentation/computers/raspberry-pi.html#gpio'],
    headers: [[
      ['3V3', 'power', 3.3], ['5V', 'power', 5], ['GP2', 'gpio'], ['5V', 'power', 5], ['GP3', 'gpio'], ['GND', 'gnd'], ['GP4', 'gpio'], ['GP14', 'gpio'], ['GND', 'gnd'], ['GP15', 'gpio'],
      ['GP17', 'gpio'], ['GP18', 'gpio'], ['GP27', 'gpio'], ['GND', 'gnd'], ['GP22', 'gpio'], ['GP23', 'gpio'], ['3V3', 'power', 3.3], ['GP24', 'gpio'], ['GP10', 'gpio'], ['GND', 'gnd'],
      ['GP9', 'gpio'], ['GP25', 'gpio'], ['GP11', 'gpio'], ['GP8', 'gpio'], ['GND', 'gnd'], ['GP7', 'gpio'], ['GP0', 'gpio'], ['GP1', 'gpio'], ['GP5', 'gpio'], ['GND', 'gnd'],
      ['GP6', 'gpio'], ['GP12', 'gpio'], ['GP13', 'gpio'], ['GND', 'gnd'], ['GP19', 'gpio'], ['GP16', 'gpio'], ['GP26', 'gpio'], ['GP20', 'gpio'], ['GND', 'gnd'], ['GP21', 'gpio']
    ].map(([name, role, volts], k) => {
      const n = /^GP(\d+)$/.exec(name)?.[1]
      return pin(name, role, { ...(volts ? { volts } : {}), aliases: [...(n ? [`GPIO${n}`, `BCM${n}`] : []), `pin${k + 1}`, `pin ${k + 1}`] })
    })]
  },
  // Raspberry Pi Pico (RP2040), pins 1–20 down the left side from the USB end, 21–40 up the right side. Names from the
  // Pico datasheet's Figure 2 ("The pinout of the Raspberry Pi Pico Rev3 board"; pin 33 is a ground box whose function
  // the text names AGND). Source: https://datasheets.raspberrypi.com/pico/pico-datasheet.pdf. Limits: RP2040
  // datasheet §2.19.4, "Output drive strength can be set to 2mA, 4mA, 8mA or 12mA" (default 4 mA; "not hard limits"),
  // Table 625 "Maximum Total IOVDD current" 50 mA; 5 V on a pin is past Table 622's absolute maximum (IOVDD + 0.5 V).
  pico: {
    logic: 3.3, fiveVolt: false, limits: { pin: 12, pinMax: 12, total: 50 },
    sources: ['https://datasheets.raspberrypi.com/pico/pico-datasheet.pdf', 'https://datasheets.raspberrypi.com/rp2040/rp2040-datasheet.pdf'],
    headers: [
      [gpio('GP0', 'GPIO0'), gpio('GP1', 'GPIO1'), pin('GND', 'gnd'), gpio('GP2', 'GPIO2'), gpio('GP3', 'GPIO3'), gpio('GP4', 'GPIO4'), gpio('GP5', 'GPIO5'), pin('GND', 'gnd'),
        gpio('GP6', 'GPIO6'), gpio('GP7', 'GPIO7'), gpio('GP8', 'GPIO8'), gpio('GP9', 'GPIO9'), pin('GND', 'gnd'), gpio('GP10', 'GPIO10'), gpio('GP11', 'GPIO11'),
        gpio('GP12', 'GPIO12'), gpio('GP13', 'GPIO13'), pin('GND', 'gnd'), gpio('GP14', 'GPIO14'), gpio('GP15', 'GPIO15')],
      [gpio('GP16', 'GPIO16'), gpio('GP17', 'GPIO17'), pin('GND', 'gnd'), gpio('GP18', 'GPIO18'), gpio('GP19', 'GPIO19'), gpio('GP20', 'GPIO20'), gpio('GP21', 'GPIO21'), pin('GND', 'gnd'),
        gpio('GP22', 'GPIO22'), pin('RUN', 'other'), gpio('GP26', 'GPIO26', 'ADC0'), gpio('GP27', 'GPIO27', 'ADC1'), pin('AGND', 'gnd'), gpio('GP28', 'GPIO28', 'ADC2'),
        pin('ADC_VREF', 'other'), pin('3V3(OUT)', 'power', { volts: 3.3, aliases: ['3V3', '3.3V'] }), pin('3V3_EN', 'other'), pin('GND', 'gnd'), pin('VSYS', 'power', { volts: 5, in: true }), pin('VBUS', 'power', { volts: 5 })]
    ]
  }
})
