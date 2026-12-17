import { bootstrapApplication } from '@angular/platform-browser';

import { installRipple } from './controls/ripple';
import { ReferenceComponent } from './reference/reference.component';

bootstrapApplication(ReferenceComponent)
    .then((app) => app.onDestroy(installRipple(document)))
    .catch(console.error);
