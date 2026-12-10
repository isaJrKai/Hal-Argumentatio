import { describe,expect,it } from 'vitest';
import {
  hashSiteSnapshot,
  publishApprovedWebsiteVersion,
  rollbackToApprovedWebsiteVersion,
  WebsitePublishError,
  type ImmutableSiteVersion,
  type PublishDependencies,
  type PublishTransaction,
} from '../../src/siteBuilder/publishGovernance';

const snapshot={pages:[{id:'home',sections:[{type:'hero',headline:'Drain clearing in Kampala'}]}]};
const hash=hashSiteSnapshot(snapshot);
const at='2026-12-10T08:00:00.000Z';
const approval={
 workspaceId:'workspace-publish',siteId:'site-publish',siteVersionId:'version-1',
 contentHash:hash,approvedBy:'owner-1',approvedAt:at,
};
const gates=['performance','accessibility','seo','readability','legal','truth'] as const;
function version(publishedAt:string|null=null):ImmutableSiteVersion{
 return {
  workspaceId:approval.workspaceId,siteId:approval.siteId,id:approval.siteVersionId,number:1,
  snapshot,contentHash:hash,approvedBy:approval.approvedBy,approvedContentHash:hash,
  approvedAt:at,publishedAt,
  qualityReport:{allPassed:true,contentHash:hash,generatedAt:at,gates:gates.map(id=>({id,passed:true,issues:[],evidence:{}}))},
 };
}
function harness(options:{httpStatus?:number;structuredDataValid?:boolean;observedHash?:string;deployReject?:boolean}={}){
 const audits:any[]=[],deployments:any[]=[],published:any[]=[];
 let stored=version(null);
 const tx:PublishTransaction={
  loadVersionForUpdate:async()=>stored,
  createDeployment:async(record)=>{deployments.push(record);},
  loadDeploymentForUpdate:async()=>null,
  markDeploymentDeploying:async()=>{},
  markDeploymentLive:async({deploymentId,url,verification})=>{
   const record=deployments.find(d=>d.id===deploymentId);
   Object.assign(record,{status:'live',url,verification});
  },
  markDeploymentNeedsReconciliation:async({deploymentId,reason})=>{
   const record=deployments.find(d=>d.id===deploymentId);
   if(record)Object.assign(record,{status:'needs_reconciliation',reason});
  },
  markVersionPublished:async({publishedAt})=>{stored={...stored,publishedAt};published.push(publishedAt);},
  setSitePublishedVersion:async()=>{},
  markPriorLiveDeploymentsSuperseded:async()=>{},
  appendAudit:async(input)=>{audits.push(input);},
 };
 const deps:PublishDependencies={
  repository:{withTransaction:async work=>work(tx)},
  deployer:{deploy:async()=>{if(options.deployReject)throw new Error('provider unavailable');return {deployReference:'deploy-ref-1',url:'https://sites.example.test/site-1'};}},
  verifier:{verify:async()=>({httpStatus:options.httpStatus??200,structuredDataValid:options.structuredDataValid??true,observedContentHash:options.observedHash??hash,checkedAt:at})},
  now:()=>new Date(at),
  createId:()=> 'stable-test-id',
 };
 return {deps,audits,deployments,published,getVersion:()=>stored};
}
describe('payload-bound website publishing and rollback',()=>{
 it('records a live publish only after exact approval and live URL/structured data verification',async()=>{
  const h=harness();
  const result=await publishApprovedWebsiteVersion(approval,h.deps,'idempotency-1');
  expect(result.status).toBe('live');
  expect(result.url).toBe('https://sites.example.test/site-1');
  expect(h.getVersion().publishedAt).toBe(at);
  expect(h.deployments[0].status).toBe('live');
  expect(h.audits.map(a=>a.action)).toEqual(['WEBSITE_PUBLISH_REQUESTED','WEBSITE_PUBLISHED']);
 });
 it('rejects stale or mismatched approval hashes before deploying',async()=>{
  const h=harness();
  await expect(publishApprovedWebsiteVersion({...approval,contentHash:'b'.repeat(64)},h.deps,'idempotency-2'))
   .rejects.toMatchObject({code:'APPROVAL_HASH_MISMATCH'});
  expect(h.deployments).toHaveLength(0);
 });
 it('refuses to publish when the stored quality report is not content-bound or passing',async()=>{
  const h=harness();
  h.getVersion().qualityReport={allPassed:false,contentHash:hash,gates:[]};
  await expect(publishApprovedWebsiteVersion(approval,h.deps,'idempotency-3'))
   .rejects.toMatchObject({code:'QUALITY_GATES_NOT_PASSED'});
  expect(h.deployments).toHaveLength(0);
 });
 it('does not mark uncertain provider deploys live and routes them to reconciliation',async()=>{
  const h=harness({deployReject:true});
  await expect(publishApprovedWebsiteVersion(approval,h.deps,'idempotency-4'))
   .rejects.toMatchObject({code:'DEPLOY_NEEDS_RECONCILIATION'});
  expect(h.deployments[0].status).toBe('needs_reconciliation');
  expect(h.getVersion().publishedAt).toBeNull();
 });
 it('does not mark a provider-accepted deploy live without HTTP 200 and valid structured data',async()=>{
  const h=harness({httpStatus:503,structuredDataValid:false});
  await expect(publishApprovedWebsiteVersion(approval,h.deps,'idempotency-5'))
   .rejects.toMatchObject({code:'LIVE_VERIFICATION_NEEDS_RECONCILIATION'});
  expect(h.deployments[0].status).toBe('needs_reconciliation');
  expect(h.getVersion().publishedAt).toBeNull();
 });
 it('restores a previously published immutable version and appends a rollback audit',async()=>{
  const h=harness();
  h.getVersion().publishedAt=at;
  const result=await rollbackToApprovedWebsiteVersion(approval,h.deps,'rollback-1');
  expect(result.status).toBe('live');
  expect(h.deployments[0].status).toBe('live');
  expect(h.audits.map(a=>a.action)).toContain('WEBSITE_ROLLED_BACK');
  expect(h.getVersion().contentHash).toBe(hash);
 });
});
