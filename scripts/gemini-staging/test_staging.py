import copy
import unittest
import staging as s

class ProposedStagingTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls): cls.j,cls.registry,cls.fixtures=s.validate()

    def test_all_supplied_suites(self):
        n=0
        for suite in self.fixtures['test_suites']:
            for case in suite['cases']:
                with self.subTest(suite=suite['finding_id'],case=case['case_id']):
                    self.assertEqual(s.evaluate(self.registry,suite['finding_id'],suite['product_id'],case['inputs']),case['expected'])
                    n+=1
        self.assertEqual(len(self.fixtures['test_suites']),20)
        self.assertEqual(n,77)

    def test_matrix(self):
        self.assertEqual(len(self.registry),37)
        self.assertEqual(len(self.j['matrix']),1512)
        self.assertEqual(s.proposal()['matrix_counts'],s.COUNTS)
        self.assertEqual(self.j['my_apex_card']['status'],'UNMAPPED')

    def test_gates(self):
        for rows in (self.j['rules_mandatory_A'],self.j['guidance_qualitative_B'],self.j['corroborated_secondary_C'],self.j['observational_D'],self.j['prior_estimates_E']):
            for row in rows:
                if row.get('finding_id') not in self.registry:
                    self.assertEqual(s.evaluate(self.registry,row.get('finding_id'),row['product_id'],{}),s.NA)
        for field,value in [('classification','B'),('condition_type','procedural'),('knockout_candidate',False),('factor_id','F24'),('statutory_cross_cutting',True),('product_id','UNMAPPED')]:
            reg=copy.deepcopy(self.registry); reg['GMR-0027'][field]=value
            self.assertEqual(s.evaluate(reg,'GMR-0027','#02',{'score_value':720,'score_model':'FICO_8'}),s.NA)
        for p,f in s.PROCEDURAL:
            r={'product_id':p,'factor_id':f,'classification':'A','condition_type':'mandatory_eligibility','knockout_candidate':True}
            self.assertFalse(s.eligible(r))
        self.assertFalse(s.PRODUCTION_ENABLED)
        self.assertTrue(all(not r['production_enabled'] and r['approval_status']=='proposed' for r in self.registry.values()))

    def test_pending_channel_and_score(self):
        for rid,r in self.registry.items():
            if r['source_verification_status']!='pending_direct_fetch': continue
            if r['product_id']=='#31':
                self.assertEqual(s.evaluate(self.registry,rid,'#31',{'channel':'FNBO branch'}),s.NA)
                self.assertEqual(s.evaluate(self.registry,rid,'#31',{'channel':'FNBO-Upstart online'}),s.REVIEW)
                self.assertEqual(s.evaluate(self.registry,rid,'#31',{}),s.REVIEW)
            else: self.assertEqual(s.evaluate(self.registry,rid,'#50',{'score_value':720,'score_model':'VantageScore_3.0'}),s.REVIEW)
        self.assertEqual(s.proposed_route('#58','LightStream')['status'],'CLOSED (Oct 2026)')
        self.assertTrue(s.proposed_route('#58','Truist branch/phone')['owner_signoff_required'])

    def test_compound_sofi(self):
        for n,p,l,want in [(0,None,None,s.NA),(1,3,0,s.MET),(2,2,0,s.NOT_MET),(2,3,1,s.NOT_MET),(2,3,None,s.REVIEW),(2,None,1,s.REVIEW),(None,3,0,s.REVIEW)]:
            self.assertEqual(s.evaluate_sofi_repeat(self.registry,{'existing_sofi_pl_count':n,'min_payments_made_per_loan':p,'late_in_last_3_max':l}),want)

    def test_missing_and_invalid(self):
        for rid,r in self.registry.items():
            if r['source_verification_status']=='verified_primary_verbatim': self.assertEqual(s.evaluate(self.registry,rid,r['product_id'],{}),s.REVIEW)
        for x in (None,-1,True,'0',0.5,float('nan')):
            self.assertEqual(s.evaluate(self.registry,'GMR-0040','#08',{'active_americu_quickcash_count':x}),s.REVIEW)
        for model in (None,'VantageScore_3.0','VantageScore_4.0','FICO_unknown'):
            self.assertEqual(s.evaluate(self.registry,'GMR-0027','#02',{'score_value':720,'score_model':model}),s.REVIEW)
        self.assertEqual(s.evaluate(self.registry,'GMR-0030','#03',{'active_amex_pl_bl_count':1}),s.REVIEW)

    def test_quarantine(self):
        proposal=s.proposal()
        self.assertEqual({r['contradiction_id'] for r in proposal['quarantined_legacy_rules']},s.QUARANTINE)
        self.assertEqual(proposal['status'],'proposed_staging_only')
        self.assertTrue(proposal['human_approval_required'])

if __name__=='__main__': unittest.main(verbosity=2)
