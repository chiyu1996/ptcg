const fs = require('node:fs');

const resolutions = [
  [1200,720], [1280,720], [1280,800], [1366,768], [1440,900],
  [1600,900], [1680,1050], [1920,1080], [1920,1200], [2560,1440], [2560,1600],
  [3440,1440], [3840,2160],
];

function windowOptions(width, height) {
  const sizes = resolutions.filter(([w,h]) => w <= width && h <= height);
  // On small or scaled displays the work area can be smaller than our lowest preset.
  return sizes.length ? sizes : [[width,height]];
}

function fullscreenOptions({size:{width,height},scaleFactor}) {
  // Scale the game viewport uniformly, keeping the monitor's aspect ratio.
  const sizes = resolutions.filter(([w,h]) =>
    w <= width * scaleFactor && h <= height * scaleFactor &&
    Math.abs(w / h - width / height) < 0.002);
  if (!sizes.some(([w,h]) => w === width && h === height)) sizes.push([width,height]);
  return sizes.sort(([a],[b]) => a-b);
}

function setupDisplay(win, screen, file) {
  // Measure the native frame before entering fullscreen. All sizes are in DIP.
  const [outerWidth,outerHeight] = win.getSize();
  const [contentWidth,contentHeight] = win.getContentSize();
  const frameWidth = outerWidth - contentWidth, frameHeight = outerHeight - contentHeight;
  const display = () => screen.getDisplayMatching(win.getBounds());
  let fullscreenSize;
  const options = () => {
    if (win.isFullScreen()) return fullscreenOptions(display());
    const {width,height} = display().workArea;
    return windowOptions(width - frameWidth, height - frameHeight);
  };

  function getDisplay() {
    const {width,height} = display().size;
    return {
      fullscreen: win.isFullScreen(),
      size: win.isFullScreen() ? fullscreenSize : win.getContentSize().join('x'),
      screen: `${width}x${height}`, options: options().map(size => size.join('x')),
    };
  }

  function applyScale() {
    const monitor = display();
    const {width,height} = monitor.size;
    const selected = fullscreenOptions(monitor).find(size => size.join('x') === fullscreenSize);
    if (!selected) fullscreenSize = `${width}x${height}`;
    win.webContents.setZoomFactor(win.isFullScreen() && selected ? width / selected[0] : 1);
  }

  function modeChanged() {
    applyScale();
    win.webContents.send('pokemart:display-changed');
  }

  function placeWindow(width, height) {
    const area = display().workArea;
    const maxWidth = area.width - frameWidth, maxHeight = area.height - frameHeight;
    win.setMinimumSize(Math.min(1200,area.width), Math.min(720,area.height));
    if (win.isMaximized()) win.unmaximize();
    const w = Math.min(maxWidth, Math.max(1200 - frameWidth, width)) + frameWidth;
    const h = Math.min(maxHeight, Math.max(720 - frameHeight, height)) + frameHeight;
    win.setBounds({
      x: area.x + Math.floor((area.width - w) / 2),
      y: area.y + Math.floor((area.height - h) / 2), width: w, height: h,
    });
  }

  function setDisplay(value) {
    if (typeof value === 'boolean') win.setFullScreen(value);
    else {
      const size = options().find(size => size.join('x') === value);
      if (!size) throw new Error('Unsupported window resolution');
      if (win.isFullScreen()) {
        fullscreenSize = value;
        applyScale();
      } else placeWindow(...size);
    }
    return getDisplay();
  }

  let saved;
  try {
    saved = JSON.parse(fs.readFileSync(file,'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') console.warn('Could not load display settings', error);
  }
  const valid = Number.isSafeInteger(saved?.width) && saved.width > 0 &&
    Number.isSafeInteger(saved?.height) && saved.height > 0;
  if (valid) placeWindow(saved.width, saved.height);
  else placeWindow(1440,900);
  fullscreenSize = saved?.fullscreenSize;
  win.on('enter-full-screen',modeChanged);
  win.on('leave-full-screen',modeChanged);
  win.webContents.on('did-finish-load',applyScale);
  screen.on('display-metrics-changed',modeChanged);
  win.on('closed',()=>screen.removeListener('display-metrics-changed',modeChanged));
  if (!valid || saved.fullscreen !== false) win.setFullScreen(true);

  win.on('close', () => {
    const {width,height} = win.getNormalBounds();
    try {
      fs.writeFileSync(file, JSON.stringify({
        fullscreen: win.isFullScreen(), fullscreenSize,
        width: width - frameWidth, height: height - frameHeight,
      }));
    } catch (error) {
      console.warn('Could not save display settings', error);
    }
  });
  return {getDisplay,setDisplay};
}

module.exports = { setupDisplay };
