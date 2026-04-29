# Webpack UI

### Setup

```bash
npm install

npm run demo:install
```

## Running the App

### Development Mode (with logging)
```bash
npm run dev
```

### Production Mode
```bash
npm start
```

The app will open with a dark theme interface. Click **"Open project"** to select a project folder that contains a `webpack.config.js` file.

## Usage

1. **Open a Project** - Click the Open project button and select a folder with webpack config
2. **Choose Mode** - Select `development` or `production` from the dropdown
3. **Build** - Click Build to run a single webpack build
4. **Watch** - Click Watch to rebuild automatically on file changes
5. **Analyze** - View results in tabs:
   - **Overview** - Summary metrics
   - **Bundle** - Assets and modules by size
   - **Tree-shaking** - Unused exports
   - **Performance** - Build warnings and timings
   - **Logs** - Build output

## Development

The app uses:
- **Electron** - Desktop framework
- **Webpack** - Build tool (analyzed)
- **Vanilla JS** - No frameworks for UI

