import { app } from '../app.js';
import { appConfig } from './app.config.js';

app.listen(appConfig.port, () => {
  console.log(`Server running on http://localhost:${appConfig.port}`);
});
