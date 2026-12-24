import './src/lib/engine';
import 'expo-router/entry';
import { hasWidget } from './src/widget/card';

// The widget is drawn by the app's own code, which the phone starts for it out of sight.
if (hasWidget) {
  const { registerWidgetTaskHandler } = require('react-native-android-widget');
  registerWidgetTaskHandler((props) => require('./src/widget/ShareCard').onWidget(props));
}
