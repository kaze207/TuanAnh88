// Đăng tin mới / sửa tin: thông tin xe, tiện nghi, vị trí, ảnh (tối đa 10 ảnh JPG, PNG, WebP; mỗi ảnh tối đa 5 MB)
import { initDashboard } from '../../components/dashboard-layout.js';
import { get, put, del, patch, upload } from '../../core/api.js';
import { escapeHtml, safeUrl, qs, qsa, showFieldErrors, CAR_STATUS } from '../../core/utils.js';
import { toast, toastError, setBusy, errorState, confirmDialog } from '../../core/ui.js';
import { icon } from '../../core/icons.js';
import { MAX_CAR_IMAGES } from '../../core/config.js';

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_MB = 5;
let catalog = null;
let car = null; // tin đang sửa (null khi đăng mới)
const newFiles = []; // ảnh chọn khi đăng mới: [{ file, url }]

const opt = (list, selected, placeholder) => `<option value="">${placeholder}</option>${list.map((x) => `<option value="${x.id}" ${Number(x.id) === Number(selected) ? 'selected' : ''}>${escapeHtml(x.name)}</option>`).join('')}`;

function formHtml() {
  const v = car || { origin: 'DOMESTIC', isNegotiable: true, featureIds: [] };
  const year = new Date().getFullYear();
  const groups = catalog.features.reduce((a, f) => { (a[f.groupName] = a[f.groupName] || []).push(f); return a; }, {});
  return `
  <form id="car-form" novalidate>
    ${car && car.status === 'REJECTED' && car.rejectReason ? `<div class="alert danger mb-4"><strong>Tin bị từ chối:</strong> ${escapeHtml(car.rejectReason)}</div>` : ''}
    ${car && ['APPROVED', 'HIDDEN'].includes(car.status) ? '<div class="alert warning mb-4">Tin này đang được duyệt. Khi lưu thay đổi, tin sẽ chuyển sang Chờ duyệt và tạm thời không hiển thị cho đến khi được duyệt lại.</div>' : ''}
    <div class="alert danger hidden mb-4 form-error" role="alert"></div>
    <section class="card form-section"><div class="card-header"><h2>1. Thông tin cơ bản</h2>${car ? `<span class="badge ${CAR_STATUS[car.status].cls}">${CAR_STATUS[car.status].label}</span>` : ''}</div><div class="card-body">
      <div class="form-grid">
        <div class="field"><label for="brandId" class="required">Hãng xe</label><select id="brandId" class="select" required>${opt(catalog.brands, v.brandId, 'Chọn hãng')}</select></div>
        <div class="field"><label for="modelId" class="required">Dòng xe</label><select id="modelId" name="modelId" class="select" required></select></div>
        <div class="field"><label for="version">Phiên bản</label><input id="version" name="version" class="input" maxlength="100" placeholder="Ví dụ: 1.5G CVT" value="${escapeHtml(v.version || '')}"></div>
        <div class="field"><label for="manufactureYear" class="required">Năm sản xuất</label><input id="manufactureYear" name="manufactureYear" type="number" class="input" min="1950" max="${year + 1}" required value="${escapeHtml(v.manufactureYear || '')}"></div>
        <div class="field full"><label for="title">Tiêu đề tin</label><input id="title" name="title" class="input" maxlength="200" placeholder="Để trống để hệ thống tự đặt theo hãng, dòng, phiên bản, năm" value="${escapeHtml(car ? v.title : '')}"></div>
        <div class="field"><label for="price" class="required">Giá bán (triệu đồng)</label><input id="price" name="price" type="number" class="input" min="1" step="1" required value="${v.price ? Math.round(v.price / 1e6) : ''}"><div class="hint" id="price-hint"></div></div>
        <div class="field"><label for="mileage" class="required">Số km đã đi</label><input id="mileage" name="mileage" type="number" class="input" min="0" max="2000000" step="100" required value="${escapeHtml(v.mileage ?? '')}"></div>
        <div class="field full"><label class="check"><input type="checkbox" name="isNegotiable" ${v.isNegotiable ? 'checked' : ''}> Có thể thương lượng giá</label></div>
      </div></div></section>

    <section class="card form-section"><div class="card-header"><h2>2. Thông số kỹ thuật</h2></div><div class="card-body">
      <div class="form-grid three">
        <div class="field"><label for="bodyTypeId" class="required">Kiểu dáng</label><select id="bodyTypeId" name="bodyTypeId" class="select" required>${opt(catalog.bodyTypes, v.bodyTypeId, 'Chọn kiểu dáng')}</select></div>
        <div class="field"><label for="fuelTypeId" class="required">Nhiên liệu</label><select id="fuelTypeId" name="fuelTypeId" class="select" required>${opt(catalog.fuelTypes, v.fuelTypeId, 'Chọn nhiên liệu')}</select></div>
        <div class="field"><label for="transmissionId" class="required">Hộp số</label><select id="transmissionId" name="transmissionId" class="select" required>${opt(catalog.transmissions, v.transmissionId, 'Chọn hộp số')}</select></div>
        <div class="field"><label for="engineCapacity">Dung tích động cơ (lít)</label><input id="engineCapacity" name="engineCapacity" type="number" class="input" min="0" max="10" step="0.1" value="${escapeHtml(v.engineCapacity ?? '')}"><div class="hint">Xe điện nhập 0</div></div>
        <div class="field"><label for="seats">Số chỗ ngồi</label><input id="seats" name="seats" type="number" class="input" min="2" max="50" value="${escapeHtml(v.seats ?? '')}"></div>
        <div class="field"><label for="doors">Số cửa</label><input id="doors" name="doors" type="number" class="input" min="2" max="6" value="${escapeHtml(v.doors ?? '')}"></div>
        <div class="field"><label for="exteriorColor">Màu ngoại thất</label><input id="exteriorColor" name="exteriorColor" class="input" maxlength="50" value="${escapeHtml(v.exteriorColor || '')}"></div>
        <div class="field"><label for="interiorColor">Màu nội thất</label><input id="interiorColor" name="interiorColor" class="input" maxlength="50" value="${escapeHtml(v.interiorColor || '')}"></div>
        <div class="field"><label for="ownerCount">Số đời chủ</label><input id="ownerCount" name="ownerCount" type="number" class="input" min="1" max="20" value="${escapeHtml(v.ownerCount ?? '')}"></div>
        <div class="field"><label for="origin">Xuất xứ</label><select id="origin" name="origin" class="select"><option value="DOMESTIC" ${v.origin === 'DOMESTIC' ? 'selected' : ''}>Lắp ráp trong nước</option><option value="IMPORTED" ${v.origin === 'IMPORTED' ? 'selected' : ''}>Nhập khẩu</option></select></div>
      </div></div></section>

    <section class="card form-section"><div class="card-header"><h2>3. Tiện nghi và an toàn</h2></div><div class="card-body feature-picker">
      ${Object.entries(groups).map(([g, list]) => `<fieldset><legend>${escapeHtml(g)}</legend><div class="checks">${list.map((f) => `<label class="check"><input type="checkbox" name="featureIds" value="${f.id}" ${v.featureIds.includes(f.id) ? 'checked' : ''}> ${escapeHtml(f.name)}</label>`).join('')}</div></fieldset>`).join('')}
    </div></section>

    <section class="card form-section"><div class="card-header"><h2>4. Nơi xem xe</h2></div><div class="card-body">
      <div class="form-grid three">
        <div class="field"><label for="provinceName">Thành phố</label><input id="provinceName" class="input" value="${escapeHtml((catalog.serviceArea && catalog.serviceArea.name) || 'Hà Nội')}" disabled><input type="hidden" id="provinceId" name="provinceId" value="${escapeHtml((catalog.serviceArea && catalog.serviceArea.provinceId) || 1)}"></div>
        <div class="field"><label for="districtId" class="required">Khu vực ở Hà Nội</label><select id="districtId" name="districtId" class="select" required></select></div>
        <div class="field"><label for="wardId">Phường, xã</label><select id="wardId" name="wardId" class="select"></select></div>
        <div class="field full"><label for="addressLine">Địa chỉ cụ thể</label><input id="addressLine" name="addressLine" class="input" maxlength="255" placeholder="Số nhà, tên đường (không bắt buộc)" value="${escapeHtml(v.addressLine || '')}"></div>
      </div></div></section>

    <section class="card form-section"><div class="card-header"><h2>5. Mô tả</h2></div><div class="card-body">
      <div class="field"><label for="description">Mô tả tình trạng xe</label><textarea id="description" name="description" class="textarea" maxlength="5000" rows="7" placeholder="Lịch sử bảo dưỡng, tình trạng máy, gầm, nội thất, giấy tờ...">${escapeHtml(v.description || '')}</textarea></div>
    </div></section>

    <section class="card form-section"><div class="card-header"><h2>6. Hình ảnh</h2><span class="small muted" id="img-count"></span></div><div class="card-body stack">
      <label class="dropzone" id="dropzone" for="image-input">${icon('upload')}<div><strong>Bấm để chọn ảnh</strong> hoặc kéo thả ảnh vào đây</div><div class="hint">Tối đa ${MAX_CAR_IMAGES} ảnh JPG, PNG hoặc WebP, mỗi ảnh tối đa ${MAX_MB} MB. Ảnh đầu tiên là ảnh đại diện.</div></label>
      <input type="file" id="image-input" accept="image/jpeg,image/png,image/webp" multiple class="sr-only">
      <div class="image-manager" id="image-manager"></div>
    </div></section>

    <div class="form-actions">
      <a class="btn secondary" href="/seller/cars.html">Hủy</a>
      ${!car || car.status === 'DRAFT' ? '<button type="button" class="btn secondary" data-submit="draft">Lưu nháp</button>' : ''}
      <button type="button" class="btn lg" data-submit="publish">${car ? 'Lưu và gửi duyệt' : 'Thêm xe và gửi duyệt'}</button>
    </div>
  </form>`;
}

function fillModels(selected) {
  const brandId = qs('#brandId').value;
  const list = catalog.models.filter((m) => String(m.brandId) === brandId);
  qs('#modelId').innerHTML = opt(list, selected, brandId ? 'Chọn dòng xe' : 'Chọn hãng trước');
  qs('#modelId').disabled = !brandId;
}

async function fillDistricts(selected, wardSelected) {
  const sel = qs('#districtId');
  const items = catalog.districts || [];
  sel.innerHTML = opt(items, selected, items.length ? 'Chọn khu vực ở Hà Nội' : 'Không có dữ liệu khu vực');
  sel.disabled = !items.length;
  await fillWards(wardSelected);
}

async function fillWards(selected) {
  const districtId = qs('#districtId').value;
  const sel = qs('#wardId');
  if (!districtId) { sel.innerHTML = opt([], null, 'Chọn khu vực trước'); sel.disabled = true; return; }
  const { items } = await get(`/catalog/districts/${districtId}/wards`);
  sel.innerHTML = opt(items, selected, 'Không chọn');
  sel.disabled = !items.length;
}

function updatePriceHint() {
  const v = Number(qs('#price').value);
  qs('#price-hint').textContent = v > 0 ? `= ${(v * 1e6).toLocaleString('vi-VN')} đồng` : 'Ví dụ: 650 nghĩa là 650 triệu đồng';
}

/* -------- Ảnh -------- */
function renderImages() {
  const box = qs('#image-manager');
  if (car) {
    const imgs = car.images;
    qs('#img-count').textContent = `${imgs.length}/${MAX_CAR_IMAGES} ảnh`;
    box.innerHTML = imgs.map((img, i) => `
      <div class="image-item ${img.isPrimary ? 'primary' : ''}"><img src="${escapeHtml(safeUrl(img.url))}" alt="Ảnh ${i + 1}">
        ${img.isPrimary ? '<span class="badge navy tag">Ảnh đại diện</span>' : ''}
        <div class="tools">
          <span><button type="button" class="icon-btn" data-move="-1" data-id="${img.id}" aria-label="Đưa lên trước" ${i === 0 ? 'disabled' : ''}>${icon('chevronLeft')}</button>
          <button type="button" class="icon-btn" data-move="1" data-id="${img.id}" aria-label="Đưa ra sau" ${i === imgs.length - 1 ? 'disabled' : ''}>${icon('chevronRight')}</button></span>
          <span>${img.isPrimary ? '' : `<button type="button" class="icon-btn" data-primary="${img.id}" aria-label="Đặt làm ảnh đại diện" title="Đặt làm ảnh đại diện">${icon('star')}</button>`}
          <button type="button" class="icon-btn" data-remove-img="${img.id}" aria-label="Xóa ảnh" title="Xóa ảnh">${icon('trash')}</button></span>
        </div></div>`).join('');
  } else {
    qs('#img-count').textContent = `${newFiles.length}/${MAX_CAR_IMAGES} ảnh`;
    box.innerHTML = newFiles.map((f, i) => `
      <div class="image-item ${i === 0 ? 'primary' : ''}"><img src="${f.url}" alt="Ảnh ${i + 1}">${i === 0 ? '<span class="badge navy tag">Ảnh đại diện</span>' : ''}
        <div class="tools"><span><button type="button" class="icon-btn" data-move-new="-1" data-i="${i}" aria-label="Đưa lên trước" ${i === 0 ? 'disabled' : ''}>${icon('chevronLeft')}</button>
          <button type="button" class="icon-btn" data-move-new="1" data-i="${i}" aria-label="Đưa ra sau" ${i === newFiles.length - 1 ? 'disabled' : ''}>${icon('chevronRight')}</button></span>
          <button type="button" class="icon-btn" data-remove-new="${i}" aria-label="Bỏ ảnh">${icon('trash')}</button></div></div>`).join('');
  }
}

function validFiles(files) {
  const current = car ? car.images.length : newFiles.length;
  const ok = [];
  for (const f of files) {
    if (!ALLOWED.includes(f.type)) { toast(`"${f.name}" không phải ảnh JPG, PNG hoặc WebP`, 'error'); continue; }
    if (f.size > MAX_MB * 1024 * 1024) { toast(`"${f.name}" lớn hơn ${MAX_MB} MB`, 'error'); continue; }
    if (current + ok.length >= MAX_CAR_IMAGES) { toast(`Tối đa ${MAX_CAR_IMAGES} ảnh mỗi tin`, 'warning'); break; }
    ok.push(f);
  }
  return ok;
}

async function addFiles(files) {
  const list = validFiles(Array.from(files));
  if (!list.length) return;
  if (!car) {
    list.forEach((file) => newFiles.push({ file, url: URL.createObjectURL(file) }));
    renderImages();
    return;
  }
  const form = new FormData();
  list.forEach((f) => form.append('images', f));
  try {
    toast('Đang tải ảnh lên...', 'info', 2000);
    const r = await upload(`/cars/${car.id}/images`, form);
    car.images = r.images;
    renderImages();
    toast(r.status !== car.status && r.status === 'PENDING' ? 'Đã thêm ảnh. Tin chuyển sang chờ duyệt lại.' : 'Đã thêm ảnh', 'success');
    car.status = r.status;
  } catch (err) {
    toastError(err);
  }
}

function bindImages() {
  const input = qs('#image-input');
  input.addEventListener('change', () => { addFiles(input.files); input.value = ''; });
  const dz = qs('#dropzone');
  ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('drag'); }));
  ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('drag'); }));
  dz.addEventListener('drop', (e) => addFiles(e.dataTransfer.files));
  qs('#image-manager').addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    try {
      if (b.dataset.removeNew !== undefined) {
        const [f] = newFiles.splice(Number(b.dataset.removeNew), 1);
        URL.revokeObjectURL(f.url);
      } else if (b.dataset.moveNew !== undefined) {
        const i = Number(b.dataset.i);
        const j = i + Number(b.dataset.moveNew);
        [newFiles[i], newFiles[j]] = [newFiles[j], newFiles[i]];
      } else if (b.dataset.removeImg) {
        if (!(await confirmDialog({ title: 'Xóa ảnh', message: 'Ảnh sẽ bị xóa khỏi tin đăng.', confirmText: 'Xóa ảnh', danger: true }))) return;
        const r = await del(`/cars/${car.id}/images/${b.dataset.removeImg}`);
        car.images = r.images;
        car.status = r.status;
      } else if (b.dataset.primary) {
        car.images = (await patch(`/cars/${car.id}/images/${b.dataset.primary}/primary`)).images;
      } else if (b.dataset.move) {
        const ids = car.images.map((x) => x.id);
        const i = ids.indexOf(Number(b.dataset.id));
        const j = i + Number(b.dataset.move);
        [ids[i], ids[j]] = [ids[j], ids[i]];
        car.images = (await put(`/cars/${car.id}/images/order`, { imageIds: ids })).images;
      }
      renderImages();
    } catch (err) {
      toastError(err);
    }
  });
}

function collect(form) {
  const num = (v) => (v === '' ? null : Number(v));
  return {
    title: form.title.value.trim(),
    modelId: num(form.modelId.value),
    version: form.version.value.trim(),
    manufactureYear: num(form.manufactureYear.value),
    price: form.price.value ? Math.round(Number(form.price.value) * 1e6) : null,
    mileage: num(form.mileage.value),
    isNegotiable: form.isNegotiable.checked,
    bodyTypeId: num(form.bodyTypeId.value),
    fuelTypeId: num(form.fuelTypeId.value),
    transmissionId: num(form.transmissionId.value),
    engineCapacity: num(form.engineCapacity.value),
    seats: num(form.seats.value),
    doors: num(form.doors.value),
    exteriorColor: form.exteriorColor.value.trim(),
    interiorColor: form.interiorColor.value.trim(),
    ownerCount: num(form.ownerCount.value),
    origin: form.origin.value,
    provinceId: (catalog.serviceArea && catalog.serviceArea.provinceId) || num(form.provinceId.value),
    districtId: num(form.districtId.value),
    wardId: num(form.wardId.value),
    addressLine: form.addressLine.value.trim(),
    description: form.description.value.trim(),
    featureIds: qsa('input[name="featureIds"]:checked', form).map((i) => Number(i.value)),
  };
}

function clientCheck(data, publish) {
  const errors = [];
  if (!data.modelId) errors.push({ field: 'modelId', message: 'Vui lòng chọn hãng và dòng xe' });
  if (!data.manufactureYear) errors.push({ field: 'manufactureYear', message: 'Vui lòng nhập năm sản xuất' });
  if (!data.price || data.price < 1e6) errors.push({ field: 'price', message: 'Vui lòng nhập giá bán (đơn vị triệu đồng)' });
  if (data.mileage === null) errors.push({ field: 'mileage', message: 'Vui lòng nhập số km đã đi' });
  if (!data.bodyTypeId) errors.push({ field: 'bodyTypeId', message: 'Vui lòng chọn kiểu dáng' });
  if (!data.fuelTypeId) errors.push({ field: 'fuelTypeId', message: 'Vui lòng chọn nhiên liệu' });
  if (!data.transmissionId) errors.push({ field: 'transmissionId', message: 'Vui lòng chọn hộp số' });
  if (!data.districtId) errors.push({ field: 'districtId', message: 'Vui lòng chọn khu vực ở Hà Nội' });
  if (data.title && data.title.length < 10) errors.push({ field: 'title', message: 'Tiêu đề cần ít nhất 10 ký tự hoặc để trống' });
  const imgCount = car ? car.images.length : newFiles.length;
  if (publish && imgCount === 0) errors.push({ field: 'images', message: 'Cần ít nhất 1 ảnh xe để gửi duyệt' });
  return errors;
}

async function submit(mode, button) {
  const form = qs('#car-form');
  const publish = mode === 'publish';
  const data = collect(form);
  const errors = clientCheck(data, publish);
  const errBox = qs('.form-error', form);
  if (errors.length) {
    errBox.textContent = errors.map((e) => e.message).join('. ');
    errBox.classList.remove('hidden');
    showFieldErrors(form, errors.filter((e) => e.field !== 'images'));
    errBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  errBox.classList.add('hidden');
  showFieldErrors(form, []);
  setBusy(button, true, 'Đang lưu...');
  try {
    if (car) {
      const r = await put(`/cars/${car.id}`, { ...data, submitForReview: publish });
      toast(r.status === 'PENDING' ? 'Đã lưu và gửi duyệt' : 'Đã lưu thay đổi', 'success');
    } else {
      const fd = new FormData();
      Object.entries(data).forEach(([k, v]) => {
        if (k === 'featureIds') fd.append(k, JSON.stringify(v));
        else if (v !== null && v !== '') fd.append(k, String(v));
      });
      fd.append('saveAsDraft', String(!publish));
      newFiles.forEach((f) => fd.append('images', f.file));
      await upload('/cars', fd);
      toast(publish ? 'Đã đăng tin. Tin sẽ hiển thị sau khi được duyệt.' : 'Đã lưu nháp', 'success');
    }
    setTimeout(() => { window.location.href = '/seller/cars.html'; }, 700);
  } catch (err) {
    errBox.textContent = err.message;
    errBox.classList.remove('hidden');
    if (err.details) showFieldErrors(form, err.details);
    errBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setBusy(button, false);
  }
}

(async () => {
  const id = Number(new URLSearchParams(window.location.search).get('id')) || null;
  const { main } = await initDashboard({ active: id ? 'seller-cars' : 'seller-new', title: id ? 'Sửa thông tin xe' : 'Thêm xe của showroom', subtitle: 'Chỉ bán tại Hà Nội. Điền đầy đủ thông tin và chọn khu vực Hà Nội để khách dễ xem xe.' });
  try {
    catalog = await get('/catalog');
    if (id) {
      car = await get(`/cars/${id}/edit`);
      if (car.status === 'SOLD') {
        main.innerHTML = '<div class="alert info">Tin đã bán không thể chỉnh sửa. <a href="/seller/cars.html">Quay lại danh sách</a></div>';
        return;
      }
    }
  } catch (err) {
    main.innerHTML = errorState(err);
    return;
  }
  main.innerHTML = formHtml();
  fillModels(car && car.modelId);
  qs('#brandId').addEventListener('change', () => fillModels());
  await fillDistricts(car && car.districtId, car && car.wardId);
  qs('#districtId').addEventListener('change', () => fillWards());
  qs('#price').addEventListener('input', updatePriceHint);
  updatePriceHint();
  renderImages();
  bindImages();
  qsa('[data-submit]').forEach((b) => b.addEventListener('click', () => submit(b.dataset.submit, b)));
})();
