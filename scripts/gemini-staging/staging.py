"""Offline proposal evaluator. No database, network, live matching or approval effects."""
from __future__ import annotations
import csv
import json
import hashlib
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / 'docs/lender-research-reference/2026-12-14/gemini'
PREFIX = 'loan_scout_gemini_'
MET, NOT_MET, REVIEW, NA = ('published_requirement_met', 'published_requirement_not_met', 'needs_review', 'not_applicable')
COUNTS = {'N/A':18,'A':42,'B':118,'C':23,'D':4,'E':30,'U':1277}
PROCEDURAL = {('#08','F14'),('#13','F14'),('#45','F14'),('#49','F14'),('#50','F14')}
QUARANTINE = {'C-07','C-08','C-09','C-11','C-16','C-17','C-18','C-19','C-20','C-21'}
PRODUCTS = {f'#{i:02d}' for i in range(1,64)}
FACTORS = {f'F{i:02d}' for i in range(1,25)}
CHANNELS = {'#31': {'FNBO-Upstart online':'pending_direct_fetch','FNBO branch':'separate_unverified'}, '#58': {'LightStream':'CLOSED (Oct 2026)','Truist branch/phone':'proposed_active_pending_owner_signoff'}}
PRODUCTION_ENABLED = False


def read_json(suffix):
    return json.loads((DATA / (PREFIX + suffix + '.json')).read_text(encoding='utf-8'))


def read_csv(suffix):
    with (DATA / (PREFIX + suffix + '.csv')).open(encoding='utf-8-sig', newline='') as f:
        return list(csv.DictReader(f))


def eligible(r):
    """Identity and evidence gate, not a grant of production activation."""
    return (r.get('classification') == 'A' and r.get('condition_type') == 'mandatory_eligibility'
            and r.get('knockout_candidate') is True and r.get('statutory_cross_cutting') is not True
            and r.get('product_id') in PRODUCTS and r.get('factor_id') in FACTORS
            and r.get('factor_id') != 'F24' and (r.get('product_id'),r.get('factor_id')) not in PROCEDURAL)


def build_registry(j):
    delta = [r for r in j['gemini_delta_findings'] if eligible(r) and r.get('source_verification_status') == 'verified_primary_verbatim']
    pending = [r for r in j['rules_mandatory_A'] if eligible(r) and r['product_id'] in {'#31','#50'}]
    out = {}
    for r,status in [(r,'verified_primary_verbatim') for r in delta] + [(r,'pending_direct_fetch') for r in pending]:
        key = r['finding_id']
        assert key not in out
        out[key] = {**r,'source_verification_status':status,'approval_status':'proposed','production_enabled':False}
        if r['product_id']=='#31': out[key]['application_channel']='FNBO-Upstart online'
    return out


def validate():
    j=read_json('research'); long=read_csv('coverage_matrix_long'); wide=read_csv('coverage_matrix_63x24'); delta=read_csv('delta_findings'); tests=read_json('candidate_tests')
    ids=[p['product_id'] for p in j['products']]
    assert len(ids)==63 and set(ids)==PRODUCTS and set(j['factors'])==FACTORS
    assert j['my_apex_card']['status']=='UNMAPPED'
    assert len(j['sources'])==115
    keys=lambda rows: [(r['product_id'],r['factor_id']) for r in rows]
    expected={(p,f) for p in PRODUCTS for f in FACTORS}
    assert len(j['matrix'])==len(long)==1512 and set(keys(j['matrix']))==set(keys(long))==expected
    assert len(set(keys(j['matrix'])))==len(set(keys(long)))==1512
    assert Counter(c['classification'] for c in j['matrix'])==Counter(c['classification'] for c in long)==COUNTS
    lm=dict(zip(keys(long),long)); wm={r['product_id']:r for r in wide}; assert len(wide)==len(wm)==63 and set(wm)==PRODUCTS
    assert all(len(r)==27 for r in wide)
    assert len(delta)==44 and {r['finding_id'] for r in delta}=={f'GMR-{i:04d}' for i in range(1,45)}
    dj={r['finding_id']:r for r in j['gemini_delta_findings']}
    assert len(dj)==44 and set(dj)=={r['finding_id'] for r in delta}
    for r in delta:
        d=dj[r['finding_id']]
        for field in ('product_id','factor_id','classification','condition_type','source_verification_status','predicate_group'):
            assert (d.get(field) or '')==r[field],(r['finding_id'],field)
        assert (r['knockout_candidate']=='True')==d['knockout_candidate']
    for r in j['matrix']:
        c=lm[(r['product_id'],r['factor_id'])]
        assert c['classification']==r['classification'] and c['condition']==r['condition']
        assert [x for x in c['source_ids'].split(';') if x]==r['source_ids']
        assert [x for x in c['finding_ids'].split(';') if x]==r['finding_ids']
        assert set(r['source_ids'])<=set(j['sources'])
        assert c['statutory_only']==str(r['statutory_only']) and c['prior_estimate_only']==str(r['prior_estimate_only'])
        col=r['factor_id']+' '+j['factors'][r['factor_id']]
        w=wm[r['product_id']][col]
        assert w==r['classification'] or w.startswith(r['classification']+':') or w.startswith(r['classification']+' (') or (r['classification']=='N/A' and w.startswith('Not applicable:')),(r['product_id'],col,w)
    registry=build_registry(j)
    verified={k for k,r in registry.items() if r['source_verification_status']=='verified_primary_verbatim'}
    pending={k for k,r in registry.items() if r['source_verification_status']=='pending_direct_fetch'}
    assert len(verified)==20 and len(pending)==17
    assert Counter(registry[k]['product_id'] for k in pending)=={'#31':9,'#50':8}
    assert len({(r['product_id'],r['factor_id']) for r in registry.values()})==37
    assert {(r['product_id'],r['factor_id']) for r in j['matrix'] if r['classification']=='A'}==PROCEDURAL|{(r['product_id'],r['factor_id']) for r in registry.values()}
    assert len(tests['test_suites'])==20 and {s['finding_id'] for s in tests['test_suites']}==verified
    assert {k for k,r in registry.items() if r.get('predicate_group')=='SOFI_REPEAT_AND_1'}=={'GMR-0001','GMR-0002'}
    assert QUARANTINE<={r['contradiction_id'] for r in j['contradictions']}
    return j,registry,tests


def proposed_route(product_id,channel):
    if product_id=='#58':
        if channel=='LightStream': return {'status':'CLOSED (Oct 2026)','proposed_route':'Truist branch/phone','owner_signoff_required':True,'production_enabled':False}
        if channel=='Truist branch/phone': return {'status':'proposed_active_pending_owner_signoff','proposed_route':channel,'owner_signoff_required':True,'production_enabled':False}
        return {'status':REVIEW,'proposed_route':'Truist branch/phone','owner_signoff_required':True,'production_enabled':False}
    if product_id=='#31': return {'status':CHANNELS['#31'].get(channel,REVIEW),'production_enabled':False}
    return {'status':REVIEW,'production_enabled':False}


def boolean(x):
    if type(x) is not bool: raise ValueError('missing or invalid boolean')
    return x


def num(x,integer=False,positive=False):
    import math
    if type(x) not in (int,float) or not math.isfinite(x) or x<0 or (integer and x!=int(x)) or (positive and x<=0): raise ValueError('missing or invalid numeric input')
    return x


def count(x): return num(x,integer=True)
def result(x): return MET if x else NOT_MET

def fico(x,model):
    # A generic published FICO floor can be checked with a named base FICO score.
    # This does not infer the lender's actual undisclosed model or bureau.
    if model not in {'FICO_8','FICO_9','FICO_10','FICO_10T','FICO_2','FICO_4','FICO_5'}: raise ValueError('not a compatible base FICO score')
    score=count(x)
    if not 300<=score<=850: raise ValueError('invalid score')
    return score


def cap(x,max_allowed): return count(x)+1<=max_allowed


def scoped_repeat(i,flag,fn):
    return fn() if boolean(i.get(flag)) else NA


def evaluate(registry,rule_id,product_id,inputs):
    """Synthetic/staff review only. Non-candidates never evaluate as knockout criteria."""
    r=registry.get(rule_id)
    if not r or not eligible(r) or r.get('product_id')!=product_id or inputs.get('product_id',product_id)!=product_id: return NA
    if r.get('approval_status')!='proposed' or r.get('production_enabled') is not False: return REVIEW
    if product_id=='#31':
        if inputs.get('channel')=='FNBO branch': return NA
        if inputs.get('channel')!='FNBO-Upstart online': return REVIEW
    if r.get('source_verification_status')!='verified_primary_verbatim': return REVIEW
    # No generic mapping from a credit report to lender-specific facts. The caller
    # must supply facts in the same scope as the rule; fixtures are synthetic.
    i=inputs; g=i.get
    # Enforce named channel if supplied; distinguish explicit channel-dependent rule.
    scope={'GMR-0027':{'Amex Business Blueprint online'},'GMR-0040':{'AmeriCU Online & Mobile Banking'},'GMR-0034':{'happymoney.com direct'},'GMR-0033':{'SBA Express','SBA Express (First Citizens)'},'GMR-0035':{'KeyBank online'},'GMR-0001':{'sofi.com direct'},'GMR-0002':{'sofi.com direct'},'GMR-0032':{'Chase branch / banker'},'GMR-0031':{'bestegg.com direct'},'GMR-0038':{'prosper.com'},'GMR-0043':{'prosper.com'},'GMR-0044':{'prosper.com'}}
    if rule_id in scope and g('channel') is not None and g('channel') not in scope[rule_id]: return NA
    try:
        if rule_id in {'GMR-0027','GMR-0034'}: return result(fico(g('score_value'),g('score_model')) >= (660 if rule_id=='GMR-0027' else 620))
        if rule_id=='GMR-0028': return result(all([boolean(g('has_active_amex_card')),boolean(g('has_targeted_offer'))]))
        if rule_id=='GMR-0029': return scoped_repeat(i,'has_prior_amex_pl',lambda:result(all([count(g('days_since_last_signing'))>=60,boolean(g('has_new_offer'))])))
        if rule_id=='GMR-0030':
            n=count(g('active_amex_pl_bl_count')); bloc=count(g('active_amex_bloc_count'))
            if bloc: return REVIEW
            return result(cap(n,2))
        if rule_id=='GMR-0040': return result(cap(g('active_americu_quickcash_count'),1))
        if rule_id=='GMR-0031':
            n=count(g('open_bestegg_loans')); balance=num(g('existing_balance_usd')); req=num(g('requested_loan_usd'),positive=True)
            good=boolean(g('first_loan_good_standing')) if n else True
            return result(cap(n,2) and balance+req<=100000 and good)
        if rule_id=='GMR-0032':
            scores=g('guarantor_scores');
            if not isinstance(scores,list) or not scores: return REVIEW
            valid=[fico(s.get('score'),s.get('model')) for s in scores]
            return result(any(s>=660 for s in valid))
        if rule_id=='GMR-0033':
            if not boolean(g('caivrs_prior_federal_loss')): return MET
            if g('associate_role')!='controlling_owner': return REVIEW
            return REVIEW if boolean(g('loss_satisfied')) else NOT_MET
        if rule_id=='GMR-0035':
            if g('channel') is None: return REVIEW
            return result(boolean(g('is_existing_keybank_client')))
        if rule_id=='GMR-0042':
            n=count(g('gobiz_on_target_business_membership')); total=count(g('gobiz_total_across_memberships'))
            if n>total: return REVIEW
            return result(cap(n,1) and cap(total,2))
        if rule_id=='GMR-0036':
            days=count(g('days_since_last_nfcu_card_open')); return REVIEW if days==90 else result(days>90)
        if rule_id=='GMR-0037': return result(cap(g('primary_nfcu_personal_cards'),3))
        if rule_id=='GMR-0038':
            n=count(g('open_prosper_loans')); bal=num(g('existing_principal_usd')); req=num(g('requested_usd'),positive=True)
            current=boolean(g('first_loan_current')) if n else True; months=count(g('first_loan_months_held')) if n else 6
            return result(cap(n,2) and current and months>=6 and bal+req<=50000)
        if rule_id=='GMR-0044': return scoped_repeat(i,'has_prior_prosper_loan',lambda:result(count(g('max_dpd_prosper_12m'))<=15))
        if rule_id=='GMR-0043': return scoped_repeat(i,'has_prior_prosper_loan',lambda:result(count(g('prior_prosper_chargeoffs'))==0))
        if rule_id in {'GMR-0001','GMR-0002'}:
            n=count(g('existing_sofi_pl_count'))
            if n==0: return NA
            if rule_id=='GMR-0002': return result(count(g('min_payments_made_per_loan'))>=3)
            return result(count(g('late_in_last_3_max'))==0)
        if rule_id=='GMR-0003':
            if g('strict_dated_source_required') is True: return REVIEW
            if not boolean(g('is_business_owner')): return REVIEW
            return result(cap(g('existing_wf_businessline_count'),1))
        if rule_id=='GMR-0039': return result(count(g('wf_qualifying_consumer_product_months'))>=12)
    except (ValueError,TypeError,AttributeError,KeyError): return REVIEW
    return REVIEW


def evaluate_sofi_repeat(registry,inputs):
    outcomes=[evaluate(registry,k,'#51',inputs) for k in ('GMR-0001','GMR-0002')]
    if all(o==NA for o in outcomes): return NA
    if REVIEW in outcomes or NA in outcomes: return REVIEW
    return MET if all(o==MET for o in outcomes) else NOT_MET


def proposal():
    j,registry,_=validate()
    return {'status':'proposed_staging_only','production_enabled':False,'human_approval_required':True,
            'catalog_ids':sorted(PRODUCTS),'factors':sorted(FACTORS),'my_apex_card':'UNMAPPED','channels':CHANNELS,
            'rules':list(registry.values()),'quarantined_legacy_rules':[r for r in j['contradictions'] if r['contradiction_id'] in QUARANTINE],
            'quarantine_policy':'Only the explicitly allowlisted 37 scoped candidates are evaluable here. All legacy rules, including the listed contradictions, remain archival only; no live registry changes.',
            'matrix_counts':COUNTS,'source_files':{p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(DATA.iterdir()) if p.is_file()}}


if __name__=='__main__':
    print(json.dumps(proposal(),ensure_ascii=False,indent=2))
