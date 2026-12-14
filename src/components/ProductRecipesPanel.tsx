import {useMemo, useState, type FormEvent} from 'react';
import {
  IoAdd,
  IoClose,
  IoCreateOutline,
  IoLockClosedOutline,
  IoRestaurantOutline,
  IoTrashOutline,
} from 'react-icons/io5';
import {
  calculateRecipeIngredientCost,
  calculateRecipeTotalCost,
  getProductUnitShortLabel,
  isFnbMeasurementUnit,
  type ProductItem,
  type ProductMeasurementUnit,
  type ProductRecipe,
  type RecipeIngredient,
} from '../data/masterDataStore.ts';
import type {ToastTone} from './ToastContainer.tsx';

interface ProductRecipesPanelProps {
  recipes: ProductRecipe[];
  onSaveRecipes: (next: ProductRecipe[]) => void;
  products: ProductItem[];
  onNotify: (message: string, tone?: ToastTone) => void;
}

function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

function getCompatibleIngredientUnits(
  baseUnit?: ProductMeasurementUnit,
): ProductMeasurementUnit[] {
  if (baseUnit === 'gram' || baseUnit === 'kg') return ['gram', 'kg'];
  if (baseUnit === 'ml' || baseUnit === 'liter') return ['ml', 'liter'];
  return ['gram', 'kg', 'ml', 'liter'];
}

export default function ProductRecipesPanel({
  recipes,
  onSaveRecipes,
  products,
  onNotify,
}: ProductRecipesPanelProps) {
  const fnbIngredients = useMemo(
    () =>
      products
        .filter((p) => p.isActive !== false && isFnbMeasurementUnit(p.unitType))
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name, 'id', {sensitivity: 'base'})),
    [products],
  );

  const productMap = useMemo(() => {
    const map = new Map<string, ProductItem>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const sortedMenuProducts = useMemo(
    () =>
      products
        .filter((p) => p.isActive !== false)
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name, 'id', {sensitivity: 'base'})),
    [products],
  );

  const isRecipeFeatureActive = fnbIngredients.length > 0;

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [targetProductId, setTargetProductId] = useState('');
  const [recipeName, setRecipeName] = useState('');
  const [yieldQty, setYieldQty] = useState('1');
  const [ingredients, setIngredients] = useState<RecipeIngredient[]>([]);
  const [notes, setNotes] = useState('');
  const [autoDeductStock, setAutoDeductStock] = useState(true);

  const resetForm = () => {
    const defaultIngredient = fnbIngredients[0];
    setEditingId(null);
    setTargetProductId(sortedMenuProducts[0]?.id ?? '');
    setRecipeName('');
    setYieldQty('1');
    setIngredients(
      defaultIngredient
        ? [
            {
              id: crypto.randomUUID(),
              ingredientProductId: defaultIngredient.id,
              qty: 1,
              unit: defaultIngredient.unitType ?? 'gram',
            },
          ]
        : [],
    );
    setNotes('');
    setAutoDeductStock(true);
  };

  const openCreateForm = () => {
    resetForm();
    setFormOpen(true);
  };

  const openEditForm = (recipe: ProductRecipe) => {
    setEditingId(recipe.id);
    setTargetProductId(recipe.targetProductId);
    setRecipeName(recipe.name);
    setYieldQty(String(recipe.yieldQty || 1));
    setIngredients(recipe.ingredients.map((item) => ({...item})));
    setNotes(recipe.notes);
    setAutoDeductStock(recipe.autoDeductStock);
    setFormOpen(true);
  };

  const addIngredientRow = () => {
    const first = fnbIngredients[0];
    if (!first) return;
    setIngredients((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        ingredientProductId: first.id,
        qty: 1,
        unit: first.unitType ?? 'gram',
      },
    ]);
  };

  const updateIngredientRow = (
    rowId: string,
    patch: Partial<RecipeIngredient>,
  ) => {
    setIngredients((prev) =>
      prev.map((row) => (row.id === rowId ? {...row, ...patch} : row)),
    );
  };

  const removeIngredientRow = (rowId: string) => {
    setIngredients((prev) => prev.filter((row) => row.id !== rowId));
  };

  const draftCost = useMemo(() => {
    const total = ingredients.reduce(
      (sum, row) => sum + calculateRecipeIngredientCost(row, productMap),
      0,
    );
    const parsedYield = Math.max(1, Number(yieldQty) || 1);
    return {
      total,
      perPortion: Math.round(total / parsedYield),
    };
  }, [ingredients, productMap, yieldQty]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!targetProductId) {
      onNotify('Pilih produk menu yang ingin dibuatkan resepnya', 'error');
      return;
    }
    const validIngredients = ingredients.filter(
      (ing) => ing.ingredientProductId && ing.qty > 0,
    );
    if (validIngredients.length === 0) {
      onNotify('Tambahkan minimal 1 bahan gramasi/F&B dengan takaran > 0', 'error');
      return;
    }

    const targetProd = productMap.get(targetProductId);
    const finalName =
      recipeName.trim() || `Resep ${targetProd?.name ?? 'Menu F&B'}`;
    const parsedYield = Math.max(1, Number(yieldQty) || 1);
    const nowIso = new Date().toISOString();

    if (editingId) {
      onSaveRecipes(
        recipes.map((r) =>
          r.id === editingId
            ? {
                ...r,
                targetProductId,
                name: finalName,
                yieldQty: parsedYield,
                ingredients: validIngredients,
                notes: notes.trim(),
                autoDeductStock,
                updatedAt: nowIso,
              }
            : r,
        ),
      );
      onNotify(`Resep "${finalName}" diperbarui`, 'success');
    } else {
      const created: ProductRecipe = {
        id: `recipe-${crypto.randomUUID().slice(0, 8)}`,
        targetProductId,
        name: finalName,
        yieldQty: parsedYield,
        ingredients: validIngredients,
        notes: notes.trim(),
        autoDeductStock,
        isActive: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      onSaveRecipes([created, ...recipes]);
      onNotify(`Resep "${finalName}" berhasil disimpan`, 'success');
    }

    setFormOpen(false);
    resetForm();
  };

  const handleToggleRecipeActive = (recipe: ProductRecipe) => {
    const nextActive = !recipe.isActive;
    onSaveRecipes(
      recipes.map((r) =>
        r.id === recipe.id ? {...r, isActive: nextActive} : r,
      ),
    );
    onNotify(
      `Resep "${recipe.name}" ${nextActive ? 'diaktifkan' : 'dinonaktifkan'}`,
      'info',
    );
  };

  const handleDeleteRecipe = (recipe: ProductRecipe) => {
    onSaveRecipes(recipes.filter((r) => r.id !== recipe.id));
    onNotify(`Resep "${recipe.name}" dihapus`, 'info');
  };

  if (!isRecipeFeatureActive) {
    return (
      <div className="space-y-3 rounded-2xl border border-amber-500/30 bg-surface/65 p-5 text-center backdrop-blur-[10px]">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/15 text-amber-500">
          <IoLockClosedOutline className="h-6 w-6" aria-hidden="true" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-ink">
            Menu Recipe Belum Aktif
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-ink-muted">
            Fitur Recipe hanya aktif apabila terdapat produk aktif yang memiliki
            hitungan <span className="font-semibold text-ink-2">Gramasi (g)</span>,{' '}
            <span className="font-semibold text-ink-2">Kiloan (kg)</span>,{' '}
            <span className="font-semibold text-ink-2">Mililiter (ml)</span>, atau{' '}
            <span className="font-semibold text-ink-2">Liter (L)</span> untuk
            kebutuhan F&amp;B.
          </p>
          <p className="mt-2 inline-block rounded-lg border border-line/15 bg-canvas/55 px-3 py-1.5 text-[11px] font-medium text-ink-3">
            Buka Master Data &rarr; Input / Ubah Produk &rarr; Pilih Opsi Hitungan
            Gramasi / Kiloan / Cairan.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header Recipe */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line/15 bg-surface/65 p-4 backdrop-blur-[10px]">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <IoRestaurantOutline
              className="h-4 w-4 shrink-0 text-accent"
              aria-hidden="true"
            />
            <span className="text-xs font-bold tracking-wide text-ink-2 uppercase">
              Recipe &amp; Takaran F&amp;B
            </span>
          </div>
          <p className="mt-1 text-xs text-ink-muted">
            {fnbIngredients.length} bahan gramasi/kiloan terdeteksi ·{' '}
            {recipes.filter((r) => r.isActive).length} resep aktif.
          </p>
        </div>

        <button
          type="button"
          onClick={() => (formOpen ? setFormOpen(false) : openCreateForm())}
          className={`inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-colors ${
            formOpen
              ? 'border border-line/15 bg-canvas/60 text-ink-2 hover:text-ink'
              : 'bg-accent text-on-accent hover:bg-accent-hover'
          }`}
        >
          {formOpen ? (
            <>
              <IoClose className="h-4 w-4" aria-hidden="true" />
              <span>Tutup</span>
            </>
          ) : (
            <>
              <IoAdd className="h-4 w-4" aria-hidden="true" />
              <span>Buat Resep</span>
            </>
          )}
        </button>
      </div>

      {/* Form Buat / Edit Resep */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border border-accent/35 bg-surface/75 p-4 backdrop-blur-[10px]"
        >
          <div className="border-b border-line/10 pb-2.5">
            <span className="text-sm font-bold text-ink">
              {editingId ? 'Ubah Resep Produk' : 'Resep Baru'}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="recipe-target-product"
                className="mb-1.5 block text-xs font-medium text-ink-3"
              >
                Produk Menu / Hasil Jadi
              </label>
              <select
                id="recipe-target-product"
                value={targetProductId}
                onChange={(e) => setTargetProductId(e.target.value)}
                className="h-10 w-full rounded-xl border border-line/15 bg-canvas/55 px-3 text-xs text-ink focus:border-accent focus:outline-none"
              >
                {sortedMenuProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatRupiah(p.price)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="recipe-name"
                className="mb-1.5 block text-xs font-medium text-ink-3"
              >
                Nama Resep (Opsional)
              </label>
              <input
                id="recipe-name"
                type="text"
                value={recipeName}
                onChange={(e) => setRecipeName(e.target.value)}
                placeholder="Otomatis ikuti nama produk menu"
                className="h-10 w-full rounded-xl border border-line/15 bg-canvas/55 px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
              />
            </div>
          </div>

          {/* Bahan Gramasi / Kiloan / Cairan */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-ink-2">
                Komposisi Bahan (Gramasi / Kiloan / F&amp;B)
              </span>
              <button
                type="button"
                onClick={addIngredientRow}
                className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-lg bg-accent/15 px-2.5 text-[11px] font-bold text-accent hover:bg-accent/25"
              >
                <IoAdd className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tambah Bahan</span>
              </button>
            </div>

            <div className="space-y-2">
              {ingredients.map((row) => {
                const selectedSource = productMap.get(row.ingredientProductId);
                const compatibleUnits = getCompatibleIngredientUnits(
                  selectedSource?.unitType,
                );
                const rowCost = calculateRecipeIngredientCost(row, productMap);

                return (
                  <div
                    key={row.id}
                    className="grid grid-cols-1 gap-2 rounded-xl border border-line/15 bg-canvas/45 p-2.5 sm:grid-cols-[1.5fr_0.7fr_0.7fr_auto]"
                  >
                    <select
                      value={row.ingredientProductId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        const nextProd = productMap.get(nextId);
                        updateIngredientRow(row.id, {
                          ingredientProductId: nextId,
                          unit: nextProd?.unitType ?? 'gram',
                        });
                      }}
                      className="h-9 w-full rounded-lg border border-line/15 bg-surface px-2.5 text-xs text-ink focus:border-accent focus:outline-none"
                    >
                      {fnbIngredients.map((ing) => (
                        <option key={ing.id} value={ing.id}>
                          {ing.name} ({getProductUnitShortLabel(ing.unitType)})
                        </option>
                      ))}
                    </select>

                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={row.qty}
                      onChange={(e) =>
                        updateIngredientRow(row.id, {
                          qty: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      placeholder="Takaran"
                      className="h-9 w-full rounded-lg border border-line/15 bg-surface px-2.5 text-xs tabular-nums text-ink focus:border-accent focus:outline-none"
                    />

                    <select
                      value={row.unit}
                      onChange={(e) =>
                        updateIngredientRow(row.id, {
                          unit: e.target.value as ProductMeasurementUnit,
                        })
                      }
                      className="h-9 w-full rounded-lg border border-line/15 bg-surface px-2 text-xs text-ink focus:border-accent focus:outline-none"
                    >
                      {compatibleUnits.map((u) => (
                        <option key={u} value={u}>
                          {getProductUnitShortLabel(u)}
                        </option>
                      ))}
                    </select>

                    <div className="flex items-center justify-between gap-2 sm:justify-end">
                      <span className="text-[11px] font-semibold text-accent tabular-nums">
                        {formatRupiah(rowCost)}
                      </span>
                      {ingredients.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeIngredientRow(row.id)}
                          aria-label="Hapus bahan"
                          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-ink-muted hover:bg-rose-500/15 hover:text-rose-500"
                        >
                          <IoTrashOutline className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="recipe-yield"
                className="mb-1.5 block text-xs font-medium text-ink-3"
              >
                Hasil Jadi (Porsi)
              </label>
              <input
                id="recipe-yield"
                type="number"
                min={1}
                value={yieldQty}
                onChange={(e) => setYieldQty(e.target.value)}
                className="h-10 w-full rounded-xl border border-line/15 bg-canvas/55 px-3 text-xs tabular-nums text-ink focus:border-accent focus:outline-none"
              />
            </div>

            <div className="flex flex-col justify-center rounded-xl border border-accent/25 bg-accent/[0.06] px-3 py-2">
              <span className="text-[10px] font-semibold text-ink-muted uppercase">
                Estimasi HPP Bahan / Porsi
              </span>
              <span className="mt-0.5 text-sm font-bold text-accent tabular-nums">
                {formatRupiah(draftCost.perPortion)}
              </span>
            </div>
          </div>

          <div>
            <label
              htmlFor="recipe-notes"
              className="mb-1.5 block text-xs font-medium text-ink-3"
            >
              Catatan / Cara Penyajian (Opsional)
            </label>
            <textarea
              id="recipe-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Seduh espresso 30ml lalu campur gula aren 25g dan susu 150ml..."
              className="w-full rounded-xl border border-line/15 bg-canvas/55 px-3 py-2 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-line/12 bg-canvas/45 px-3 py-2.5">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-ink">
                Potong Stok Bahan Otomatis Saat Terjual
              </p>
              <p className="text-[10px] text-ink-muted">
                Stok bahan baku berkurang sesuai takaran ketika produk menu
                dicheckout di Kasir.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={autoDeductStock}
              onClick={() => setAutoDeductStock((prev) => !prev)}
              className="flex shrink-0 cursor-pointer items-center"
            >
              <span
                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                  autoDeductStock ? 'bg-accent' : 'bg-line/20'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform ${
                    autoDeductStock
                      ? 'translate-x-[18px] bg-on-accent'
                      : 'translate-x-[3px] bg-ink-3'
                  }`}
                />
              </span>
            </button>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                resetForm();
              }}
              className="min-h-[38px] cursor-pointer rounded-xl border border-line/15 px-3.5 text-xs font-medium text-ink-2 hover:bg-line/[0.06]"
            >
              Batal
            </button>
            <button
              type="submit"
              className="min-h-[38px] cursor-pointer rounded-xl bg-accent px-4 text-xs font-bold text-on-accent hover:bg-accent-hover"
            >
              {editingId ? 'Simpan Resep' : 'Tambahkan Resep'}
            </button>
          </div>
        </form>
      )}

      {/* Daftar Resep */}
      {recipes.length === 0 ? (
        <div className="rounded-2xl border border-line/15 bg-surface/65 p-6 text-center backdrop-blur-[10px]">
          <IoRestaurantOutline
            className="mx-auto mb-2 h-8 w-8 text-accent/70"
            aria-hidden="true"
          />
          <p className="text-sm font-semibold text-ink">Belum ada resep F&amp;B</p>
          <p className="mt-1 text-xs text-ink-muted">
            Menu Recipe sudah aktif! Susun takaran bahan gramasi/kiloan untuk
            setiap menu Anda.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {recipes.map((recipe) => {
            const targetProd = productMap.get(recipe.targetProductId);
            const {costPerPortion} = calculateRecipeTotalCost(
              recipe,
              productMap,
            );
            const sellingPrice = targetProd?.price ?? 0;
            const margin = sellingPrice - costPerPortion;

            return (
              <div
                key={recipe.id}
                className={`rounded-2xl border p-3.5 backdrop-blur-[10px] transition-colors ${
                  recipe.isActive
                    ? 'border-accent/45 bg-surface/75'
                    : 'border-line/15 bg-surface/55 opacity-70'
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-sm font-bold text-ink">
                        {recipe.name}
                      </p>
                      <span className="shrink-0 rounded-md border border-accent/30 bg-accent/10 px-1.5 py-0.5 text-[10px] font-bold leading-none text-accent">
                        {recipe.yieldQty} porsi
                      </span>
                      {recipe.autoDeductStock && (
                        <span className="shrink-0 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold leading-none text-emerald-600 dark:text-emerald-400">
                          Auto Stok
                        </span>
                      )}
                    </div>

                    <p className="mt-1 text-[11px] text-ink-muted">
                      Menu: {targetProd?.name ?? 'Produk Dihapus'} · HPP/porsi:{' '}
                      <span className="font-semibold text-ink-2">
                        {formatRupiah(costPerPortion)}
                      </span>
                      {sellingPrice > 0 && (
                        <>
                          {' '}
                          · Margin:{' '}
                          <span
                            className={`font-semibold ${
                              margin >= 0 ? 'text-emerald-500' : 'text-rose-500'
                            }`}
                          >
                            {formatRupiah(margin)}
                          </span>
                        </>
                      )}
                    </p>

                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {recipe.ingredients.map((ing) => {
                        const src = productMap.get(ing.ingredientProductId);
                        return (
                          <span
                            key={ing.id}
                            className="rounded-lg border border-line/12 bg-canvas/55 px-2 py-0.5 text-[10px] font-medium text-ink-2 tabular-nums"
                          >
                            {src?.name ?? 'Bahan'}: {ing.qty}{' '}
                            {getProductUnitShortLabel(ing.unit)}
                          </span>
                        );
                      })}
                    </div>

                    {recipe.notes && (
                      <p className="mt-1.5 text-[11px] italic text-ink-muted">
                        &ldquo;{recipe.notes}&rdquo;
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={recipe.isActive}
                      onClick={() => handleToggleRecipeActive(recipe)}
                      aria-label={`${recipe.isActive ? 'Nonaktifkan' : 'Aktifkan'} ${recipe.name}`}
                      className="flex min-h-[34px] cursor-pointer items-center justify-center rounded-lg px-1"
                    >
                      <span
                        className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                          recipe.isActive ? 'bg-accent' : 'bg-line/20'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform ${
                            recipe.isActive
                              ? 'translate-x-[18px] bg-on-accent'
                              : 'translate-x-[3px] bg-ink-3'
                          }`}
                        />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditForm(recipe)}
                      aria-label={`Ubah ${recipe.name}`}
                      className="flex min-h-[34px] min-w-[34px] cursor-pointer items-center justify-center rounded-lg text-ink-muted hover:bg-line/[0.06] hover:text-ink"
                    >
                      <IoCreateOutline className="h-4 w-4" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteRecipe(recipe)}
                      aria-label={`Hapus ${recipe.name}`}
                      className="flex min-h-[34px] min-w-[34px] cursor-pointer items-center justify-center rounded-lg text-ink-muted hover:bg-rose-500/15 hover:text-rose-500"
                    >
                      <IoTrashOutline className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
