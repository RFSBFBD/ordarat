import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AR_TRANSLATIONS } from '../../../core/constants/translations';
import { ApiService } from '../../../core/services/api.service';
import { AuthService } from '../../../core/services/auth.service';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { ONBOARDING_STYLES } from '../onboarding.styles';

/**
 * Business join form (restaurant OR grocery). Submitting stores a PENDING
 * application only; the admin's approval is what creates the store and
 * grants the merchant role. Nothing here grants any privilege.
 */
interface BranchDraft {
  name: string;
  address: string;
  phone: string;
  hasLocation: boolean;
  latitude: number;
  longitude: number;
}

@Component({
  selector: 'app-business-onboarding',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent],
  template: `
    <div class="onboarding-wrapper">
      <div class="onboarding-card">
        <h2 class="title">{{ t.businessOnboarding.title }}</h2>
        <p class="desc">{{ t.businessOnboarding.desc }}</p>

        <div class="section-head">
          <span class="section-num">١</span>
          <div><strong>عن نشاطك</strong><small>الاسم واللوجو ونوع النشاط. ده اللي بيظهر للزباين.</small></div>
        </div>

        <div class="form-group">
          <label class="label">{{ t.businessOnboarding.nameLabel }} *</label>
          <input
            type="text"
            [(ngModel)]="businessName"
            class="input-field"
            [placeholder]="t.businessOnboarding.namePlaceholder"
          />
          <span *ngIf="showErrors && !businessName" class="error-text">
            {{ t.businessOnboarding.nameRequired }}
          </span>
        </div>

        <div class="form-group">
          <label class="label">{{ t.businessOnboarding.logoLabel }} *</label>
          <div class="logo-row">
            <div class="logo-preview" [class.empty]="!logoData">
              <img *ngIf="logoData" [src]="logoData" [alt]="businessName || t.businessOnboarding.logoLabel" />
              <span *ngIf="!logoData">{{ t.businessOnboarding.logoEmpty }}</span>
            </div>
            <label class="btn btn-location logo-pick">
              {{ logoData ? t.businessOnboarding.logoChange : t.businessOnboarding.logoPick }}
              <input type="file" accept="image/png,image/jpeg,image/webp" hidden (change)="onLogoSelected($event)" />
            </label>
          </div>
          <span class="field-hint">{{ t.businessOnboarding.logoHint }}</span>
          <span *ngIf="logoError" class="error-text">{{ logoError }}</span>
          <span *ngIf="showErrors && !logoData && !logoError" class="error-text">{{ t.businessOnboarding.logoRequired }}</span>
        </div>

        <div class="form-group">
          <label class="label">{{ t.businessOnboarding.typeLabel }} *</label>
          <div class="choices-row">
            <button
              type="button"
              class="choice-chip"
              [class.active]="type === 'restaurant'"
              (click)="type = 'restaurant'"
            >
              {{ t.businessOnboarding.typeRestaurant }}
            </button>
            <button
              type="button"
              class="choice-chip"
              [class.active]="type === 'grocery'"
              (click)="type = 'grocery'"
            >
              {{ t.businessOnboarding.typeGrocery }}
            </button>
          </div>
          <span *ngIf="showErrors && !type" class="error-text">{{ t.businessOnboarding.typeRequired }}</span>
        </div>

        <div class="section-head">
          <span class="section-num">٢</span>
          <div><strong>التواصل والمكان</strong><small>التليفون بيظهر للإدارة بس. العنوان والمنطقة جوه قنا.</small></div>
        </div>

        <div class="form-group">
          <label class="label phone-label">
            <app-icon name="phone" [size]="16" />
            {{ t.businessOnboarding.phoneLabel }} *
          </label>
          <span class="field-hint phone-hint">{{ t.businessOnboarding.phoneHint }}</span>
          <input
            type="tel"
            inputmode="numeric"
            [(ngModel)]="phone"
            class="input-field"
            placeholder="01012345678"
            maxlength="11"
          />
          <span *ngIf="showErrors && !isPhoneValid()" class="error-text">
            {{ t.businessOnboarding.phoneInvalid }}
          </span>
        </div>

        <div class="form-group">
          <label class="label">{{ t.businessOnboarding.areaLabel }} *</label>
          <input
            type="text"
            [(ngModel)]="neighborhood"
            class="input-field"
            [placeholder]="t.businessOnboarding.areaPlaceholder"
          />
          <span class="field-hint">{{ t.businessOnboarding.areaHint }}</span>
          <span *ngIf="showErrors && !neighborhood.trim()" class="error-text">
            {{ t.businessOnboarding.areaRequired }}
          </span>
        </div>

        <div class="form-group">
          <label class="label">{{ t.businessOnboarding.addressLabel }} *</label>
          <input
            type="text"
            [(ngModel)]="address"
            class="input-field"
            [placeholder]="t.businessOnboarding.addressPlaceholder"
          />
          <span *ngIf="showErrors && !address" class="error-text">
            {{ t.businessOnboarding.addressRequired }}
          </span>
        </div>

        <div class="location-box">
          <div class="loc-status" [class.success]="hasLocation">
            <span class="loc-line">
              <app-icon name="map-pin" [size]="16" />
              {{ hasLocation ? t.businessOnboarding.locationShared : t.businessOnboarding.locationRequired }}
            </span>
          </div>
          <button type="button" class="btn btn-location" [disabled]="isLocating" (click)="requestLocation()">
            {{ isLocating ? t.customer.geolocation.locating : t.businessOnboarding.locationBtn }}
          </button>
          <div *ngIf="locationError" class="location-error-box">
            <p>{{ locationError }}</p>
            <small>{{ t.customer.geolocation.deniedHelp }}</small>
          </div>
        </div>

        <div class="section-head">
          <span class="section-num">٣</span>
          <div><strong>المواعيد والفروع</strong><small>ميعاد الفتح والإغلاق، والسجل التجاري لو عندك، وفروعك.</small></div>
        </div>

        <div class="form-group">
          <label class="label">مواعيد العمل *</label>
          <div class="hours-row">
            <label class="hours-field">من
              <input type="time" name="opensAt" [(ngModel)]="opensAt" class="input-field" dir="ltr" />
            </label>
            <label class="hours-field">إلى
              <input type="time" name="closesAt" [(ngModel)]="closesAt" class="input-field" dir="ltr" />
            </label>
          </div>
          <span *ngIf="showErrors && (!opensAt || !closesAt)" class="error-text">اكتب ميعاد الفتح والإغلاق</span>
        </div>

        <div class="form-group">
          <label class="label">رقم السجل التجاري (اختياري)</label>
          <input type="text" name="commercialRegister" [(ngModel)]="commercialRegister" class="input-field" dir="ltr" maxlength="60" />
        </div>

        <div class="form-group">
          <label class="label">{{ t.businessOnboarding.branchesLabel }} *</label>
          <div class="choices-row">
            <button
              type="button"
              class="choice-chip"
              [class.active]="hasBranches === true"
              (click)="hasBranches = true; branches.length === 0 && addBranch()"
            >
              {{ t.businessOnboarding.branchesYes }}
            </button>
            <button
              type="button"
              class="choice-chip"
              [class.active]="hasBranches === false"
              (click)="hasBranches = false"
            >
              {{ t.businessOnboarding.branchesNo }}
            </button>
          </div>
          <div *ngIf="hasBranches === true" class="branches-list">
            <p class="field-hint">{{ t.businessOnboarding.branchesNote }}</p>
            <div class="branch-box" *ngFor="let b of branches; let i = index">
              <div class="branch-head">
                <strong>{{ t.businessOnboarding.branchTitle }} {{ i + 1 }}</strong>
                <button type="button" class="link-btn" (click)="removeBranch(i)">{{ t.businessOnboarding.branchRemove }}</button>
              </div>
              <input type="text" [(ngModel)]="b.name" class="input-field" [placeholder]="t.businessOnboarding.branchName" />
              <input type="text" [(ngModel)]="b.address" class="input-field" [placeholder]="t.businessOnboarding.branchAddress" />
              <input type="tel" inputmode="numeric" maxlength="11" [(ngModel)]="b.phone" class="input-field" [placeholder]="t.businessOnboarding.branchPhone" />
              <button type="button" class="btn btn-location" (click)="locateBranch(b)">
                {{ b.hasLocation ? t.businessOnboarding.locationShared : t.businessOnboarding.branchLocationBtn }}
              </button>
              <span *ngIf="showErrors && !isBranchValid(b)" class="error-text">{{ t.businessOnboarding.branchInvalid }}</span>
            </div>
            <button type="button" class="btn btn-outline add-branch" (click)="addBranch()">+ {{ t.businessOnboarding.branchAdd }}</button>
          </div>
          <span *ngIf="showErrors && hasBranches === null" class="error-text">
            {{ t.businessOnboarding.branchesRequired }}
          </span>
        </div>

        <div *ngIf="submitError" class="error-box">{{ submitError }}</div>

        <button class="btn btn-submit" [disabled]="isSaving" (click)="submit()">
          {{ isSaving ? t.businessOnboarding.sending : t.businessOnboarding.submitBtn }}
        </button>
      </div>
    </div>
  `,
  styles: [
    ONBOARDING_STYLES +
      `
      .section-head { display: flex; align-items: center; gap: 0.7rem; margin: 1.6rem 0 1rem; padding-top: 1.1rem; border-top: 1px solid var(--color-border); }
      .section-head:first-of-type { margin-top: 0.5rem; padding-top: 0; border-top: 0; }
      .section-num { width: 34px; height: 34px; border-radius: 50%; background: var(--color-primary); color: #fff; display: inline-flex; align-items: center; justify-content: center; font-weight: 700; flex-shrink: 0; }
      .section-head small { display: block; color: var(--color-text-muted); font-size: 0.8rem; margin-top: 2px; }
      .logo-row { display: flex; align-items: center; gap: 1rem; }
      .logo-preview {
        width: 88px; height: 88px; border-radius: 20px; overflow: hidden; flex-shrink: 0;
        background: #f4efe6; border: 1px solid var(--color-border);
        display: flex; align-items: center; justify-content: center;
        color: var(--color-text-muted); font-size: 0.8rem; text-align: center;
      }
      .logo-preview.empty { border-style: dashed; }
      .logo-preview img { width: 100%; height: 100%; object-fit: cover; }
      .logo-pick { display: inline-block; text-align: center; cursor: pointer; }
      .phone-label { display: flex; align-items: center; gap: 6px; }
      .phone-hint { margin: 2px 0 6px; }
      .branch-box { border: 1px dashed var(--color-border); border-radius: 14px; padding: 0.9rem; margin: 0.75rem 0; display: flex; flex-direction: column; gap: 0.6rem; }
      .branch-head { display: flex; justify-content: space-between; align-items: center; }
      .link-btn { background: none; border: 0; color: var(--color-danger, #c0392b); cursor: pointer; font: inherit; }
      .add-branch { width: 100%; }
      .field-hint { color: var(--color-text-muted); font-size: 0.8rem; margin-top: 4px; display: block; }
    `,
  ],
})
export class BusinessOnboardingComponent implements OnInit {
  private readonly router = inject(Router);
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly cdr = inject(ChangeDetectorRef);
  protected readonly t = AR_TRANSLATIONS;

  businessName = '';
  logoData = '';
  logoError = '';
  type: 'restaurant' | 'grocery' | '' = '';
  branches: BranchDraft[] = [];
  neighborhood = '';
  phone = '';
  address = '';
  hasBranches: boolean | null = null;
  opensAt = '';
  closesAt = '';
  commercialRegister = '';
  showErrors = false;
  isLocating = false;
  isSaving = false;
  hasLocation = false;
  locationError = '';
  submitError = '';
  private latitude = 0;
  private longitude = 0;

  ngOnInit(): void {
    this.auth.whenReady().then(() => {
      if (!this.auth.isLoggedIn()) {
        this.router.navigate(['/auth/login'], { queryParams: { returnUrl: '/auth/onboarding/business' } });
        return;
      }
      if (this.auth.profile()?.merchant_application_status === 'pending') {
        this.router.navigate(['/auth/pending']);
        return;
      }
      const profile = this.auth.profile();
      if (profile?.phone) {
        this.phone = profile.phone;
      }
    });
  }

  /** Shrinks the picked image to a 256x256 square so the upload stays small. */
  onLogoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    this.logoError = '';
    if (!file) {
      return;
    }
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type) || file.size > 8 * 1024 * 1024) {
      this.logoError = this.t.businessOnboarding.logoInvalid;
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const size = 256;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx || !img.width || !img.height) {
        this.logoError = this.t.businessOnboarding.logoInvalid;
        this.cdr.markForCheck();
        return;
      }
      const side = Math.min(img.width, img.height);
      ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      let data = canvas.toDataURL('image/webp', 0.85);
      if (!data.startsWith('data:image/webp') || data.length > 140_000) {
        data = canvas.toDataURL('image/jpeg', 0.8);
      }
      if (data.length > 140_000) {
        this.logoError = this.t.businessOnboarding.logoInvalid;
      } else {
        this.logoData = data;
      }
      this.cdr.markForCheck();
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      this.logoError = this.t.businessOnboarding.logoInvalid;
      this.cdr.markForCheck();
    };
    img.src = url;
  }

  addBranch(): void {
    this.branches.push({ name: '', address: '', phone: '', hasLocation: false, latitude: 0, longitude: 0 });
  }

  removeBranch(i: number): void {
    this.branches.splice(i, 1);
  }

  isBranchValid(b: BranchDraft): boolean {
    return !!b.name.trim() && !!b.address.trim() && b.hasLocation && (!b.phone || /^01[0125][0-9]{8}$/.test(b.phone));
  }

  locateBranch(b: BranchDraft): void {
    if (!navigator.geolocation) {
      this.locationError = this.t.customer.geolocation.unsupported;
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        b.hasLocation = true;
        b.latitude = pos.coords.latitude;
        b.longitude = pos.coords.longitude;
        this.cdr.markForCheck();
      },
      () => {
        this.locationError = this.t.customer.geolocation.denied;
        this.cdr.markForCheck();
      },
      { timeout: 10000, enableHighAccuracy: true },
    );
  }

  isPhoneValid(): boolean {
    return /^01[0125][0-9]{8}$/.test(this.phone);
  }

  requestLocation(): void {
    if (!navigator.geolocation) {
      this.locationError = this.t.customer.geolocation.unsupported;
      return;
    }
    this.isLocating = true;
    this.locationError = '';
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.isLocating = false;
        this.hasLocation = true;
        this.latitude = pos.coords.latitude;
        this.longitude = pos.coords.longitude;
        this.cdr.markForCheck();
      },
      () => {
        this.isLocating = false;
        this.locationError = this.t.customer.geolocation.denied;
        this.cdr.markForCheck();
      },
      { timeout: 10000, enableHighAccuracy: true },
    );
  }

  submit(): void {
    this.showErrors = true;
    this.submitError = '';
    if (
      !this.logoData || !this.businessName || !this.type || !this.isPhoneValid() ||
      !this.neighborhood.trim() || !this.address || !this.opensAt || !this.closesAt || this.hasBranches === null || !this.hasLocation ||
      (this.hasBranches === true && (this.branches.length === 0 || !this.branches.every((b) => this.isBranchValid(b))))
    ) {
      return;
    }
    this.isSaving = true;
    this.api
      .submitMerchantApplication({
        business_name: this.businessName,
        type: this.type as 'restaurant' | 'grocery',
        phone: this.phone,
        address: this.address,
        latitude: this.latitude,
        longitude: this.longitude,
        has_branches: this.hasBranches === true,
        area_name: this.neighborhood.trim(),
        logo: this.logoData,
        opens_at: this.opensAt,
        closes_at: this.closesAt,
        commercial_register: this.commercialRegister.trim() || null,
        branches:
          this.hasBranches === true
            ? this.branches.map((b) => ({
                name: b.name.trim(),
                address: b.address.trim(),
                phone: b.phone || null,
                latitude: b.latitude,
                longitude: b.longitude,
              }))
            : [],
      })
      .subscribe({
        next: () => {
          this.isSaving = false;
          void this.auth.refreshProfile().finally(() => {
            this.router.navigate(['/auth/pending']);
          });
        },
        error: (err: { message?: string }) => {
          this.isSaving = false;
          this.submitError = err?.message || this.t.businessOnboarding.failed;
          this.cdr.markForCheck();
        },
      });
  }
}
