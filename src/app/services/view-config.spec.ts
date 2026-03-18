import { TestBed } from '@angular/core/testing';

import { ViewConfigService } from './view-config';

describe('ViewConfigService', () => {
  let service: ViewConfigService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ViewConfigService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
