import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { LightboxService } from './lightbox.service';

describe('LightboxService', () => {
  let service: LightboxService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(LightboxService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should open lightbox with image URL and alt text', async () => {
    service.open('test-url.jpg', 'Test Alt');
    const state = await firstValueFrom(service.state$);
    expect(state.isOpen).toBe(true);
    expect(state.imageUrl).toBe('test-url.jpg');
    expect(state.imageAlt).toBe('Test Alt');
  });

  it('should open lightbox with default alt text', async () => {
    service.open('test-url.jpg');
    const state = await firstValueFrom(service.state$);
    expect(state.imageAlt).toBe('Custom Image');
  });

  it('should close lightbox', async () => {
    service.open('test-url.jpg');
    service.close();
    // the first state only: close() emits again 200ms later, resetting to the initial state
    const state = await firstValueFrom(service.state$);
    expect(state.isOpen).toBe(false);
  });

  it('should return current state', () => {
    service.open('test-url.jpg', 'Test');
    const state = service.getState();
    expect(state.isOpen).toBe(true);
    expect(state.imageUrl).toBe('test-url.jpg');
  });
});
