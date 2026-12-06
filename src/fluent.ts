/**
 * Fluent 2 (Fluent UI Web Components, MIT): the parts the page uses, and its theme, light or dark as the system is.
 */
import '@fluentui/web-components/avatar/define.js';
import '@fluentui/web-components/badge/define.js';
import '@fluentui/web-components/button/define.js';
import '@fluentui/web-components/divider/define.js';
import '@fluentui/web-components/switch/define.js';
import '@fluentui/web-components/tab/define.js';
import '@fluentui/web-components/tablist/define.js';
import '@fluentui/web-components/text/define.js';
import '@fluentui/web-components/text-input/define.js';
import { setTheme } from '@fluentui/web-components';
import { webDarkTheme, webLightTheme } from '@fluentui/tokens';

const dark = matchMedia('(prefers-color-scheme: dark)');
const apply = () => setTheme(dark.matches ? webDarkTheme : webLightTheme);
dark.addEventListener('change', apply);
apply();
