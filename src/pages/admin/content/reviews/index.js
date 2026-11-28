import ReviewsList from 'src/views/admin/content/ReviewsList'

const ContentReviewsPage = () => <ReviewsList />

ContentReviewsPage.acl = { action: 'read', subject: 'content' }

export default ContentReviewsPage
