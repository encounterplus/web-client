import { ComponentFixture, TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { LightboxComponent } from './lightbox.component';
import { LightboxService } from './lightbox.service';

describe('LightboxComponent', () => {
  let component: LightboxComponent;
  let fixture: ComponentFixture<LightboxComponent>;
  let service: LightboxService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [LightboxComponent],
      providers: [LightboxService]
    }).compileComponents();

    fixture = TestBed.createComponent(LightboxComponent);
    component = fixture.componentInstance;
    service = TestBed.inject(LightboxService);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should close lightbox on backdrop click', () => {
    vi.spyOn(service, 'close').mockImplementation(() => {});
    component.onBackdropClick();
    expect(service.close).toHaveBeenCalled();
  });

  it('should close lightbox on close button click', () => {
    vi.spyOn(service, 'close').mockImplementation(() => {});
    component.onCloseButtonClick();
    expect(service.close).toHaveBeenCalled();
  });

  it('should close lightbox on Escape key press', () => {
    vi.spyOn(service, 'close').mockImplementation(() => {});
    const event = new KeyboardEvent('keydown', { key: 'Escape' });
    component.onKeyDown(event);
    expect(service.close).toHaveBeenCalled();
  });

  it('should not close lightbox for other keys', () => {
    vi.spyOn(service, 'close').mockImplementation(() => {});
    const event = new KeyboardEvent('keydown', { key: 'Enter' });
    component.onKeyDown(event);
    expect(service.close).not.toHaveBeenCalled();
  });

  it('should stop propagation when image is clicked', () => {
    const event = new MouseEvent('click');
    vi.spyOn(event, 'stopPropagation').mockImplementation(() => {});
    component.onImageClick(event as any);
    expect(event.stopPropagation).toHaveBeenCalled();
  });

  it('should subscribe to lightbox state', async () => {
    service.open('test-image.jpg', 'Test');
    const state = await firstValueFrom(component.lightboxState$);
    expect(state.isOpen).toBe(true);
    expect(state.imageUrl).toBe('test-image.jpg');
  });
});
