import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import ModelCompanyHeader from '@/components/Dashboard/ModelPicker/ModelCompanyHeader.vue';
import { FLUX_MODES } from '@/utils/models';

const HEADER = '[data-testid="model-company-header"]';
const NAME = '[data-testid="model-company-name"]';
const COUNT = '[data-testid="model-company-count"]';
const withLogo = FLUX_MODES[2];

describe('ModelCompanyHeader', () => {
  it('renders the company name and a decorative logo from the first model', () => {
    const wrapper = mount(ModelCompanyHeader, {
      props: { company: 'Black Forest Labs', models: [withLogo] },
    });
    expect(wrapper.get(NAME).text()).toBe('Black Forest Labs');
    const img = wrapper.get('img');
    // The name sits right beside it, so the logo adds nothing for screen readers.
    expect(img.attributes('alt')).toBe('');
    expect(img.attributes('src')).toBeTruthy();
  });

  it('exposes the company name as a title for truncated text', () => {
    const wrapper = mount(ModelCompanyHeader, {
      props: { company: 'Black Forest Labs', models: [withLogo] },
    });
    expect(wrapper.get(NAME).attributes('title')).toBe('Black Forest Labs');
  });

  it.each([
    [1, '1 model'],
    [3, '3 models'],
  ])('shows the model count for %i model(s) as "%s"', (count, label) => {
    const models = Array.from({ length: count }, () => withLogo);
    const wrapper = mount(ModelCompanyHeader, { props: { company: 'BFL', models } });
    expect(wrapper.get(COUNT).text()).toBe(label);
  });

  it('is a sticky bar and carries the id the group is labelled by', () => {
    const wrapper = mount(ModelCompanyHeader, {
      props: { company: 'BFL', models: [withLogo], id: 'hdr-1' },
    });
    const header = wrapper.get(HEADER);
    expect(header.attributes('id')).toBe('hdr-1');
    expect(header.classes()).toContain('tw-sticky');
  });

  it('falls back to the provider icon when the first model has no logo', () => {
    const model = { ...withLogo, iconUrl: undefined };
    const wrapper = mount(ModelCompanyHeader, { props: { company: 'Acme', models: [model] } });
    expect(wrapper.find('img[alt=""]').exists()).toBe(false);
    expect(wrapper.get(NAME).text()).toBe('Acme');
    expect(wrapper.findComponent({ name: 'ProviderIcon' }).props('provider')).toBe(model.provider);
  });

  it('renders the name and a zero count when there are no models', () => {
    const wrapper = mount(ModelCompanyHeader, { props: { company: 'Empty', models: [] } });
    expect(wrapper.find('img').exists()).toBe(false);
    expect(wrapper.findComponent({ name: 'ProviderIcon' }).exists()).toBe(false);
    expect(wrapper.get(NAME).text()).toBe('Empty');
    expect(wrapper.get(COUNT).text()).toBe('0 models');
  });
});
