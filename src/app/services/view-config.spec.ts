import { TestBed } from '@angular/core/testing';

import { ViewConfig } from './view-config';

describe('ViewConfig', () => {
  let service: ViewConfig;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ViewConfig);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
